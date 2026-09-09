-- ---------------------------------------------------------------------------
-- Invoice / credit-note email delivery bookkeeping.
-- Idempotent: safe to run multiple times. Creates no new tables of user data.
-- ---------------------------------------------------------------------------

alter table public.orders add column if not exists invoice_email_sent_at timestamptz;
alter table public.orders add column if not exists credit_note_email_sent_at timestamptz;

-- Claims the right to send exactly one email of a given kind for an order.
-- Returns true only for the caller that wins the claim.
create or replace function public.claim_order_email(_order_id uuid, _kind text)
returns boolean language plpgsql security definer set search_path = public as $$
declare _updated integer;
begin
  if _kind = 'invoice' then
    update public.orders set invoice_email_sent_at = now()
     where id = _order_id and invoice_email_sent_at is null;
  elsif _kind = 'credit-note' then
    update public.orders set credit_note_email_sent_at = now()
     where id = _order_id and credit_note_email_sent_at is null;
  else
    return false;
  end if;
  get diagnostics _updated = row_count;
  return _updated = 1;
end $$;

-- Releases a claim when the provider call failed, so a retry can send later.
create or replace function public.release_order_email(_order_id uuid, _kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if _kind = 'invoice' then
    update public.orders set invoice_email_sent_at = null where id = _order_id;
  elsif _kind = 'credit-note' then
    update public.orders set credit_note_email_sent_at = null where id = _order_id;
  end if;
end $$;

revoke all on function public.claim_order_email(uuid, text) from public, anon, authenticated;
revoke all on function public.release_order_email(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_order_email(uuid, text) to service_role;
grant execute on function public.release_order_email(uuid, text) to service_role;
