-- Cancellation requests: mandatory reason + up to 5 sanitised JPEG photos.
alter table public.orders
  add column if not exists cancellation_attachments jsonb not null default '[]'::jsonb;

drop function if exists public.request_order_cancellation(uuid, text);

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

  -- Defensive server-side filter: only small base64 JPEG data URLs, max 5.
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
  if _o.status not in ('paid', 'packed') then
    return jsonb_build_object('ok', false, 'error', 'not_cancellable');
  end if;

  update public.orders
     set previous_status = _o.status,
         status = 'cancellation_requested',
         cancellation_reason = _clean_reason,
         cancellation_attachments = _clean,
         cancellation_requested_at = now(),
         cancellation_note = null,
         updated_at = now()
   where id = _o.id;

  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.request_order_cancellation(uuid, text, jsonb) from public, anon;
grant execute on function public.request_order_cancellation(uuid, text, jsonb) to authenticated, service_role;
