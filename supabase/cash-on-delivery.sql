-- ---------------------------------------------------------------------------
-- Cash on delivery support
-- Run this once in the Supabase SQL editor.
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists payment_method text not null default 'razorpay',
  add column if not exists cod_fee_inr integer not null default 0;

alter table public.checkout_intents
  add column if not exists payment_method text not null default 'razorpay',
  add column if not exists cod_fee_inr integer not null default 0;

-- ---------------------------------------------------------------------------
-- Places a cash-on-delivery order from a server-priced checkout intent.
-- Mirrors fulfill_paid_order: atomic, idempotent, stock-consuming.
-- ---------------------------------------------------------------------------
create or replace function public.place_cod_order(_ref text)
returns jsonb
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
  perform pg_advisory_xact_lock(hashtext(_ref));

  select * into _order from public.orders where razorpay_order_id = _ref;
  if found then
    return jsonb_build_object(
      'ok', true, 'duplicate', true, 'id', _order.id,
      'order_number', _order.order_number, 'needs_review', _order.needs_review
    );
  end if;

  select * into _intent from public.checkout_intents
   where razorpay_order_id = _ref for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'unknown_order');
  end if;
  if coalesce(_intent.payment_method, '') <> 'cod' then
    return jsonb_build_object('ok', false, 'error', 'not_cod');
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
    discount_inr, coupon_code, payment_method, cod_fee_inr
  ) values (
    _intent.user_id, _ref, null,
    _intent.subtotal_inr, _intent.shipping_inr, _intent.total_inr,
    'INR', case when _short then 'needs_review' else 'cod_pending' end,
    _intent.items, _intent.address, _intent.customer_email, true, _short, 'cod',
    coalesce(_intent.discount_inr, 0), _intent.coupon_code, 'cod', coalesce(_intent.cod_fee_inr, 0)
  ) returning * into _order;

  if _intent.coupon_id is not null then
    insert into public.coupon_redemptions (coupon_id, user_id, order_id, razorpay_order_id, discount_inr)
    values (_intent.coupon_id, _intent.user_id, _order.id, _ref, coalesce(_intent.discount_inr, 0))
    on conflict (coupon_id, razorpay_order_id) do nothing;
    get diagnostics _redeemed = row_count;
    if _redeemed > 0 then
      update public.coupons set used_count = used_count + 1 where id = _intent.coupon_id;
    end if;
  end if;

  update public.checkout_intents
     set status = case when _short then 'fulfilled_short' else 'fulfilled' end, updated_at = now()
   where razorpay_order_id = _ref;

  return jsonb_build_object(
    'ok', true, 'duplicate', false, 'id', _order.id,
    'order_number', _order.order_number, 'needs_review', _short
  );
end;
$$;

revoke all on function public.place_cod_order(text) from public, anon, authenticated;
grant execute on function public.place_cod_order(text) to service_role;

-- ---------------------------------------------------------------------------
-- Cancels a cash-on-delivery order (nothing to refund) and returns stock once.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_cod_order(_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _o public.orders;
  _line jsonb;
begin
  select * into _o from public.orders where id = _order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if coalesce(_o.payment_method, 'razorpay') <> 'cod' then
    return jsonb_build_object('ok', false, 'error', 'not_cod');
  end if;
  if _o.status = 'cancelled' then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  if _o.stock_applied and not _o.stock_restored then
    for _line in select value from jsonb_array_elements(_o.items) loop
      update public.product_overrides
         set stock = stock + greatest(1, coalesce((_line->>'qty')::int, 1)), updated_at = now()
       where slug = _line->>'slug' and stock is not null;
    end loop;
  end if;

  update public.orders
     set status = 'cancelled',
         stock_restored = _o.stock_restored or _o.stock_applied,
         status_history = coalesce(status_history, '[]'::jsonb)
           || jsonb_build_array(jsonb_build_object('status', 'cancelled', 'at', now())),
         updated_at = now()
   where id = _order_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.cancel_cod_order(uuid) from public, anon, authenticated;
grant execute on function public.cancel_cod_order(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Customers can request cancellation on cash-on-delivery orders too.
-- ---------------------------------------------------------------------------
create or replace function public.request_order_cancellation(
  _order_id uuid,
  _reason text,
  _attachments jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _o public.orders;
  _clean_reason text;
  _clean jsonb := '[]'::jsonb;
  _item jsonb;
begin
  _clean_reason := nullif(btrim(left(coalesce(_reason, ''), 500)), '');
  if _clean_reason is null or length(_clean_reason) < 10 then
    return jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;

  if jsonb_typeof(_attachments) = 'array' then
    for _item in select value from jsonb_array_elements(coalesce(_attachments, '[]'::jsonb)) limit 5 loop
      if jsonb_typeof(_item) = 'string'
         and left(_item #>> '{}', 23) = 'data:image/jpeg;base64,'
         and length(_item #>> '{}') <= 1300000 then
        _clean := _clean || jsonb_build_array(_item);
      end if;
    end loop;
  end if;

  select * into _o from public.orders
   where id = _order_id and user_id = auth.uid() for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if _o.status = 'cancellation_requested' then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if _o.status not in ('paid', 'packed', 'cod_pending') then
    return jsonb_build_object('ok', false, 'error', 'not_cancellable');
  end if;

  update public.orders
     set previous_status = _o.status,
         status = 'cancellation_requested',
         cancellation_reason = _clean_reason,
         cancellation_attachments = _clean,
         cancellation_requested_at = now(),
         status_history = coalesce(status_history, '[]'::jsonb)
           || jsonb_build_array(jsonb_build_object('status', 'cancellation_requested', 'at', now())),
         updated_at = now()
   where id = _order_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.request_order_cancellation(uuid, text, jsonb) from public, anon;
grant execute on function public.request_order_cancellation(uuid, text, jsonb) to authenticated, service_role;
