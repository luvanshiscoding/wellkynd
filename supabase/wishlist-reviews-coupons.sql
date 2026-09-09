-- Wellkynd: consent + tracking, wishlist, verified-buyer reviews, coupon engine.
-- Run ONCE in the Supabase SQL editor. Idempotent; drops nothing, deletes nothing.

-- ---------------------------------------------------------------------------
-- 1. Profiles: email + marketing consent
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists email_marketing_consent boolean not null default false;
alter table public.profiles add column if not exists marketing_consent_at timestamptz;

update public.profiles p
   set email = u.email
  from auth.users u
 where u.id = p.id and p.email is distinct from u.email;

create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email, updated_at = now() where id = new.id;
  return new;
end $$;

drop trigger if exists sync_profile_email_trg on auth.users;
create trigger sync_profile_email_trg
after insert or update of email on auth.users
for each row execute function public.sync_profile_email();

-- ---------------------------------------------------------------------------
-- 2. Marketing / analytics tracking events (server-written only)
-- ---------------------------------------------------------------------------
create table if not exists public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  guest_session_id text,
  event_type text not null check (event_type in ('add_to_cart', 'add_to_wishlist')),
  email text,
  product_slug text not null,
  qty integer not null default 1 check (qty > 0),
  template_id smallint not null check (template_id between 1 and 5),
  consent_granted boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists tracking_events_user_idx on public.tracking_events(user_id, created_at desc);
create index if not exists tracking_events_guest_idx on public.tracking_events(guest_session_id, created_at desc);
alter table public.tracking_events enable row level security;
revoke all on public.tracking_events from anon, authenticated;
grant all on public.tracking_events to service_role;

create or replace function public.merge_guest_tracking(_user_id uuid, _guest_session_id text, _email text)
returns integer language plpgsql security definer set search_path = public as $$
declare _n integer;
begin
  if _guest_session_id is null or length(_guest_session_id) = 0 then return 0; end if;
  update public.tracking_events
     set user_id = _user_id,
         email = coalesce(email, _email)
   where guest_session_id = _guest_session_id and user_id is null;
  get diagnostics _n = row_count;
  return _n;
end $$;
revoke all on function public.merge_guest_tracking(uuid, text, text) from public, anon, authenticated;
grant execute on function public.merge_guest_tracking(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Wishlists
-- ---------------------------------------------------------------------------
create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_slug text not null,
  created_at timestamptz not null default now(),
  unique (user_id, product_slug)
);
create index if not exists wishlists_user_idx on public.wishlists(user_id, created_at desc);
alter table public.wishlists enable row level security;

grant select, insert, delete on public.wishlists to authenticated;
grant all on public.wishlists to service_role;

drop policy if exists "Users read own wishlist" on public.wishlists;
create policy "Users read own wishlist" on public.wishlists
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users add to own wishlist" on public.wishlists;
create policy "Users add to own wishlist" on public.wishlists
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users remove from own wishlist" on public.wishlists;
create policy "Users remove from own wishlist" on public.wishlists
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 4. Reviews — verified buyers only
-- ---------------------------------------------------------------------------
create or replace function public.has_purchased(_user_id uuid, _product_slug text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.orders o
     where o.user_id = _user_id
       and o.status in ('paid', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'completed')
       and exists (
         select 1 from jsonb_array_elements(o.items) it
          where it->>'slug' = _product_slug
       )
  )
$$;
grant execute on function public.has_purchased(uuid, text) to authenticated, service_role;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_slug text not null,
  rating smallint not null check (rating between 1 and 5),
  title text check (char_length(title) <= 120),
  body text check (char_length(body) <= 2000),
  author_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_slug)
);
create index if not exists reviews_product_idx on public.reviews(product_slug, created_at desc);
alter table public.reviews enable row level security;

grant select on public.reviews to anon;
grant select, insert, update, delete on public.reviews to authenticated;
grant all on public.reviews to service_role;

drop policy if exists "Reviews are public" on public.reviews;
create policy "Reviews are public" on public.reviews
  for select to anon, authenticated using (true);
drop policy if exists "Verified buyers write reviews" on public.reviews;
create policy "Verified buyers write reviews" on public.reviews
  for insert to authenticated
  with check (auth.uid() = user_id and public.has_purchased(auth.uid(), product_slug));
drop policy if exists "Authors update own reviews" on public.reviews;
create policy "Authors update own reviews" on public.reviews
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Authors delete own reviews" on public.reviews;
create policy "Authors delete own reviews" on public.reviews
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 5. Coupons (server-validated only; no client access)
-- ---------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  type text not null check (type in ('percent', 'fixed')),
  value integer not null check (value > 0),
  min_subtotal_inr integer not null default 0 check (min_subtotal_inr >= 0),
  max_discount_inr integer,
  starts_at timestamptz,
  expires_at timestamptz,
  usage_limit integer,
  used_count integer not null default 0,
  per_user_limit integer default 1,
  first_order_only boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;
grant all on public.coupons to service_role;

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  razorpay_order_id text,
  discount_inr integer not null default 0,
  created_at timestamptz not null default now(),
  unique (coupon_id, razorpay_order_id)
);
create index if not exists coupon_redemptions_user_idx on public.coupon_redemptions(user_id, coupon_id);
alter table public.coupon_redemptions enable row level security;
revoke all on public.coupon_redemptions from anon, authenticated;
grant all on public.coupon_redemptions to service_role;

insert into public.coupons (code, description, type, value, max_discount_inr, per_user_limit, first_order_only)
values ('FIRST10', 'First purchase 10% off', 'percent', 10, 500, 1, true)
on conflict (code) do nothing;

create or replace function public.validate_coupon(_code text, _user_id uuid, _subtotal_inr integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare _c public.coupons; _discount integer; _used integer; _orders integer;
begin
  select * into _c from public.coupons where code = upper(trim(_code));
  if not found or not _c.active then
    return jsonb_build_object('ok', false, 'error', 'This coupon code is not valid.');
  end if;
  if _c.starts_at is not null and now() < _c.starts_at then
    return jsonb_build_object('ok', false, 'error', 'This coupon is not active yet.');
  end if;
  if _c.expires_at is not null and now() > _c.expires_at then
    return jsonb_build_object('ok', false, 'error', 'This coupon has expired.');
  end if;
  if _subtotal_inr < _c.min_subtotal_inr then
    return jsonb_build_object('ok', false, 'error',
      'Add items worth at least ' || _c.min_subtotal_inr || ' to use this coupon.');
  end if;
  if _c.usage_limit is not null and _c.used_count >= _c.usage_limit then
    return jsonb_build_object('ok', false, 'error', 'This coupon has reached its usage limit.');
  end if;
  if _c.per_user_limit is not null then
    select count(*) into _used from public.coupon_redemptions
     where coupon_id = _c.id and user_id = _user_id;
    if _used >= _c.per_user_limit then
      return jsonb_build_object('ok', false, 'error', 'You have already used this coupon.');
    end if;
  end if;
  if _c.first_order_only then
    select count(*) into _orders from public.orders where user_id = _user_id;
    if _orders > 0 then
      return jsonb_build_object('ok', false, 'error', 'This coupon is only valid on your first order.');
    end if;
  end if;

  if _c.type = 'percent' then
    _discount := floor(_subtotal_inr * _c.value / 100.0);
  else
    _discount := _c.value;
  end if;
  if _c.max_discount_inr is not null then
    _discount := least(_discount, _c.max_discount_inr);
  end if;
  _discount := greatest(0, least(_discount, _subtotal_inr));

  return jsonb_build_object('ok', true, 'coupon_id', _c.id, 'code', _c.code,
    'discount_inr', _discount, 'description', _c.description);
end $$;
revoke all on function public.validate_coupon(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.validate_coupon(text, uuid, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 6. Discount columns + redemption recorded at fulfilment
-- ---------------------------------------------------------------------------
alter table public.checkout_intents add column if not exists discount_inr integer not null default 0;
alter table public.checkout_intents add column if not exists coupon_id uuid;
alter table public.checkout_intents add column if not exists coupon_code text;
alter table public.orders add column if not exists discount_inr integer not null default 0;
alter table public.orders add column if not exists coupon_code text;

create or replace function public.fulfill_paid_order(
  _razorpay_order_id text,
  _razorpay_payment_id text,
  _source text default 'server'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _intent public.checkout_intents;
  _order public.orders;
  _line jsonb;
  _slug text;
  _qty integer;
  _updated integer;
  _short boolean := false;
  _redeemed integer;
begin
  perform pg_advisory_xact_lock(hashtext(_razorpay_order_id));

  select * into _order from public.orders where razorpay_order_id = _razorpay_order_id;
  if found then
    if coalesce(_order.razorpay_payment_id, '') = '' and coalesce(_razorpay_payment_id, '') <> '' then
      update public.orders set razorpay_payment_id = _razorpay_payment_id where id = _order.id;
    end if;
    return jsonb_build_object(
      'ok', true, 'duplicate', true, 'id', _order.id,
      'order_number', _order.order_number, 'needs_review', _order.needs_review
    );
  end if;

  select * into _intent from public.checkout_intents
   where razorpay_order_id = _razorpay_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'unknown_order');
  end if;

  for _line in
    select value from jsonb_array_elements(_intent.items) order by value->>'slug'
  loop
    _slug := _line->>'slug';
    _qty := greatest(1, coalesce((_line->>'qty')::int, 1));
    update public.product_overrides
       set stock = stock - _qty, updated_at = now()
     where slug = _slug and stock is not null and stock >= _qty;
    get diagnostics _updated = row_count;
    if _updated = 0 and exists (
      select 1 from public.product_overrides where slug = _slug and stock is not null
    ) then
      _short := true;
    end if;
  end loop;

  insert into public.orders (
    user_id, razorpay_order_id, razorpay_payment_id, subtotal_inr, shipping_inr, total_inr,
    currency, status, items, address, customer_email, stock_applied, needs_review, fulfilled_source,
    discount_inr, coupon_code
  ) values (
    _intent.user_id, _razorpay_order_id, nullif(_razorpay_payment_id, ''),
    _intent.subtotal_inr, _intent.shipping_inr, _intent.total_inr,
    'INR', case when _short then 'needs_review' else 'paid' end,
    _intent.items, _intent.address, _intent.customer_email, true, _short, _source,
    coalesce(_intent.discount_inr, 0), _intent.coupon_code
  ) returning * into _order;

  if _intent.coupon_id is not null then
    insert into public.coupon_redemptions (coupon_id, user_id, order_id, razorpay_order_id, discount_inr)
    values (_intent.coupon_id, _intent.user_id, _order.id, _razorpay_order_id, coalesce(_intent.discount_inr, 0))
    on conflict (coupon_id, razorpay_order_id) do nothing;
    get diagnostics _redeemed = row_count;
    if _redeemed > 0 then
      update public.coupons set used_count = used_count + 1 where id = _intent.coupon_id;
    end if;
  end if;

  update public.checkout_intents
     set status = case when _short then 'fulfilled_short' else 'fulfilled' end, updated_at = now()
   where razorpay_order_id = _razorpay_order_id;

  return jsonb_build_object(
    'ok', true, 'duplicate', false, 'id', _order.id,
    'order_number', _order.order_number, 'needs_review', _short
  );
end $$;
revoke all on function public.fulfill_paid_order(text, text, text) from public, anon, authenticated;
grant execute on function public.fulfill_paid_order(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Marketing consent capture (first-purchase popup + opt-in checkboxes)
-- ---------------------------------------------------------------------------
create or replace function public.record_marketing_consent(_user_id uuid, _email text, _source text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if _user_id is not null then
    update public.profiles
       set email_marketing_consent = true,
           marketing_consent_at = now(),
           email = coalesce(email, _email),
           updated_at = now()
     where id = _user_id;
  end if;
  if _email is not null and length(trim(_email)) > 3 then
    insert into public.newsletter_subscribers (email, source)
    values (lower(trim(_email)), coalesce(_source, 'popup'))
    on conflict ((lower(email))) do update set unsubscribed_at = null;
  end if;
end $$;
revoke all on function public.record_marketing_consent(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_marketing_consent(uuid, text, text) to service_role;
