-- Wellkynd security hardening.
-- Run this ONCE in the Supabase SQL editor (after production-setup.sql).
-- Idempotent: safe to run repeatedly. Does NOT drop tables or delete customer data.

-- ---------------------------------------------------------------------------
-- 1. Orders: customers may no longer create order rows directly.
--    Orders are created exclusively by the trusted server-side payment flow
--    (service_role, via public.fulfill_paid_order).
-- ---------------------------------------------------------------------------
drop policy if exists "Users insert own orders" on public.orders;
revoke insert on public.orders from authenticated;
revoke insert on public.orders from anon;

alter table public.orders add column if not exists stock_applied boolean not null default true;
alter table public.orders add column if not exists needs_review boolean not null default false;
alter table public.orders add column if not exists fulfilled_source text;
alter table public.orders alter column razorpay_payment_id drop not null;

-- ---------------------------------------------------------------------------
-- 2. Checkout intents: the server-side record of what was actually priced when
--    the Razorpay order was created. The browser is never the source of truth.
-- ---------------------------------------------------------------------------
create table if not exists public.checkout_intents (
  razorpay_order_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  address jsonb,
  subtotal_inr integer not null check (subtotal_inr >= 0),
  shipping_inr integer not null check (shipping_inr >= 0),
  total_inr integer not null check (total_inr >= 0),
  customer_email text,
  status text not null default 'created',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists checkout_intents_user_idx on public.checkout_intents(user_id, created_at desc);
alter table public.checkout_intents enable row level security;
-- No policies on purpose: only service_role (which bypasses RLS) may touch it.
revoke all on public.checkout_intents from anon, authenticated;
grant all on public.checkout_intents to service_role;

-- ---------------------------------------------------------------------------
-- 3. Product catalogue is authoritative in the database.
--    Seed rows for the built-in catalogue so price/stock/active always resolve
--    from the DB (these are the same rows admins already edit).
-- ---------------------------------------------------------------------------
insert into public.product_overrides (slug, price_inr, stock, active) values
  ('advanced-biome-support', 2499, 42, true),
  ('digestive-bitters',      1250, 28, true),
  ('vital-cleanse-clay',     1899, 16, true),
  ('nightly-bloom-magnesium',1550, 63, true),
  ('soothe-flow-tea',         950, 88, true),
  ('immunity-elixir',        1850, 34, true)
on conflict (slug) do nothing;

-- Never allow negative stock at the storage layer.
do $$ begin
  alter table public.product_overrides
    add constraint product_overrides_stock_non_negative check (stock is null or stock >= 0);
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Atomic, idempotent payment fulfilment.
--    Called only by the trusted server (webhook or post-payment server fn).
-- ---------------------------------------------------------------------------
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
begin
  -- Serialise all concurrent fulfilment attempts for this Razorpay order.
  perform pg_advisory_xact_lock(hashtext(_razorpay_order_id));

  select * into _order from public.orders where razorpay_order_id = _razorpay_order_id;
  if found then
    -- Idempotent: never insert twice, never decrement stock twice.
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

  -- Consume stock atomically. A conditional UPDATE cannot oversell: the row is
  -- locked for the duration and only decrements when enough stock remains.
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
      -- Paid but out of stock: flag for manual review / refund rather than
      -- silently creating an impossible order or losing the customer's money.
      _short := true;
    end if;
  end loop;

  insert into public.orders (
    user_id, razorpay_order_id, razorpay_payment_id, subtotal_inr, shipping_inr, total_inr,
    currency, status, items, address, customer_email, stock_applied, needs_review, fulfilled_source
  ) values (
    _intent.user_id, _razorpay_order_id, nullif(_razorpay_payment_id, ''),
    _intent.subtotal_inr, _intent.shipping_inr, _intent.total_inr,
    'INR', case when _short then 'needs_review' else 'paid' end,
    _intent.items, _intent.address, _intent.customer_email, true, _short, _source
  ) returning * into _order;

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
-- 5. One-time, race-safe first-admin bootstrap.
--    The server fn additionally requires ADMIN_BOOTSTRAP_SECRET.
-- ---------------------------------------------------------------------------
create table if not exists public.app_bootstrap (
  id boolean primary key default true check (id),
  used_by uuid,
  used_at timestamptz not null default now()
);
alter table public.app_bootstrap enable row level security;
revoke all on public.app_bootstrap from anon, authenticated;
grant all on public.app_bootstrap to service_role;

create or replace function public.claim_first_admin(_user_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  -- The single-row primary key makes this a one-time operation; concurrent
  -- callers all attempt the same PK and exactly one wins.
  insert into public.app_bootstrap (id, used_by) values (true, _user_id);
  insert into public.user_roles (user_id, role)
  values (_user_id, 'admin') on conflict (user_id, role) do nothing;
  return true;
exception when unique_violation then
  return false;
end $$;
revoke all on function public.claim_first_admin(uuid) from public, anon, authenticated;
grant execute on function public.claim_first_admin(uuid) to service_role;

-- If an admin already exists, mark bootstrap as consumed so it can never run.
insert into public.app_bootstrap (id, used_by)
select true, (select user_id from public.user_roles where role = 'admin' limit 1)
where exists (select 1 from public.user_roles where role = 'admin')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 6. Server-side rate limiting (fixed-window counters).
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limits (
  bucket text not null,
  identity text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (bucket, identity, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
grant all on public.rate_limits to service_role;

create or replace function public.rate_limit_hit(
  _bucket text, _identity text, _limit integer, _window_seconds integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare _ws timestamptz; _c integer; _w integer;
begin
  _w := greatest(coalesce(_window_seconds, 60), 1);
  _ws := to_timestamp(floor(extract(epoch from now()) / _w) * _w);
  insert into public.rate_limits (bucket, identity, window_start, count)
  values (_bucket, left(coalesce(_identity, 'unknown'), 200), _ws, 1)
  on conflict (bucket, identity, window_start)
    do update set count = public.rate_limits.count + 1
  returning count into _c;

  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return _c <= greatest(coalesce(_limit, 1), 1);
end $$;
revoke all on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 7. Public forms: no direct anonymous writes. All submissions go through
--    rate-limited, validated server functions using service_role.
-- ---------------------------------------------------------------------------
drop policy if exists "Anyone can submit feedback" on public.feedback;
revoke insert on public.feedback from anon;
revoke insert on public.feedback from authenticated;

drop policy if exists "Anyone can subscribe" on public.newsletter_subscribers;
revoke insert on public.newsletter_subscribers from anon;
revoke insert on public.newsletter_subscribers from authenticated;

-- Newsletter needs a dedupe-friendly unique index on lowercased email.
create unique index if not exists newsletter_subscribers_email_lower_idx
  on public.newsletter_subscribers ((lower(email)));

-- ---------------------------------------------------------------------------
-- 8. Cancellation requests + Razorpay refunds.
--    Customers request; admins approve; Razorpay confirms via webhook.
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists refund_id text;
alter table public.orders add column if not exists refund_amount_inr integer;
alter table public.orders add column if not exists refund_status text;
alter table public.orders add column if not exists cancellation_reason text;
alter table public.orders add column if not exists cancellation_requested_at timestamptz;
alter table public.orders add column if not exists cancellation_note text;
alter table public.orders add column if not exists previous_status text;
alter table public.orders add column if not exists stock_restored boolean not null default false;

-- Customer-initiated cancellation request. Never touches money.
create or replace function public.request_order_cancellation(
  _order_id uuid,
  _reason text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _o public.orders;
begin
  select * into _o from public.orders
   where id = _order_id and user_id = auth.uid() for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if _o.status = 'cancellation_requested' then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if _o.status not in ('paid', 'packed') then
    return jsonb_build_object('ok', false, 'error', 'not_cancellable');
  end if;

  update public.orders
     set previous_status = _o.status,
         status = 'cancellation_requested',
         cancellation_reason = nullif(left(coalesce(_reason, ''), 500), ''),
         cancellation_requested_at = now(),
         cancellation_note = null,
         updated_at = now()
   where id = _o.id;

  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.request_order_cancellation(uuid, text) from public, anon;
grant execute on function public.request_order_cancellation(uuid, text) to authenticated, service_role;

-- Applied by the trusted server after Razorpay accepts/settles/fails a refund.
-- Idempotent: stock is restored at most once per order.
create or replace function public.apply_order_refund(
  _razorpay_order_id text,
  _refund_id text default null,
  _refund_status text default 'processed',
  _amount_inr integer default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _o public.orders;
  _line jsonb;
  _slug text;
  _qty integer;
  _new_status text;
begin
  perform pg_advisory_xact_lock(hashtext('refund:' || _razorpay_order_id));

  select * into _o from public.orders
   where razorpay_order_id = _razorpay_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'unknown_order');
  end if;

  _new_status := case
    when _refund_status = 'processed' then 'refunded'
    when _refund_status = 'failed' then coalesce(nullif(_o.previous_status, ''), 'paid')
    else 'refund_initiated'
  end;

  -- Return stock exactly once, when the refund actually settles.
  if _refund_status = 'processed' and _o.stock_applied and not _o.stock_restored then
    for _line in select value from jsonb_array_elements(coalesce(_o.items, '[]'::jsonb)) loop
      _slug := _line->>'slug';
      _qty := greatest(1, coalesce((_line->>'qty')::int, 1));
      update public.product_overrides
         set stock = stock + _qty, updated_at = now()
       where slug = _slug and stock is not null;
    end loop;
  end if;

  update public.orders
     set status = _new_status,
         refund_id = coalesce(nullif(_refund_id, ''), _o.refund_id),
         refund_status = _refund_status,
         refund_amount_inr = coalesce(_amount_inr, _o.refund_amount_inr),
         needs_review = case when _refund_status = 'failed' then true else _o.needs_review end,
         stock_restored = _o.stock_restored or (_refund_status = 'processed' and _o.stock_applied),
         updated_at = now()
   where id = _o.id;

  return jsonb_build_object('ok', true, 'id', _o.id, 'status', _new_status);
end $$;
revoke all on function public.apply_order_refund(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.apply_order_refund(text, text, text, integer) to service_role;
