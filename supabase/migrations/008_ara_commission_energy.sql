alter table public.affiliate_settings add column if not exists min_withdrawal_energy integer not null default 10000 check (min_withdrawal_energy > 0);

alter table public.affiliate_withdrawals add column if not exists kind text not null default 'cash' check (kind in ('cash', 'energy'));
alter table public.affiliate_withdrawals add column if not exists energy integer check (energy is null or energy > 0);
alter table public.affiliate_withdrawals alter column payout_method drop not null;
alter table public.affiliate_withdrawals alter column payout_account_name drop not null;
alter table public.affiliate_withdrawals alter column payout_account_number drop not null;

create unique index if not exists credit_ledger_commission_ref on public.credit_ledger (ref) where reason = 'commission';

create or replace function public.request_affiliate_payout(p_user uuid, p_amount integer, p_kind text, p_price_per_energy integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_aff public.affiliates%rowtype;
  v_min integer;
  v_earned bigint;
  v_reserved bigint;
  v_energy integer;
  v_used integer;
  v_balance integer;
  v_id uuid;
begin
  if p_kind not in ('cash', 'energy') then return jsonb_build_object('error', 'bad_kind'); end if;
  select * into v_aff from public.affiliates where user_id = p_user for update;
  if not found or v_aff.status not in ('approved', 'suspended') then return jsonb_build_object('error', 'not_affiliate'); end if;

  if p_kind = 'cash' then
    if coalesce(v_aff.payout_method, '') = '' or coalesce(v_aff.payout_account_name, '') = '' or coalesce(v_aff.payout_account_number, '') = '' then
      return jsonb_build_object('error', 'no_payout');
    end if;
    if exists (select 1 from public.affiliate_withdrawals where affiliate_id = p_user and status = 'pending') then
      return jsonb_build_object('error', 'pending_exists');
    end if;
    select min_withdrawal into v_min from public.affiliate_settings where id;
  else
    select min_withdrawal_energy into v_min from public.affiliate_settings where id;
  end if;

  if p_amount is null or p_amount < coalesce(v_min, 1) then return jsonb_build_object('error', 'below_min', 'min', v_min); end if;
  select coalesce(sum(commission), 0) into v_earned from public.affiliate_commissions where affiliate_id = p_user;
  select coalesce(sum(amount), 0) into v_reserved from public.affiliate_withdrawals where affiliate_id = p_user and status in ('pending', 'paid');
  if p_amount > v_earned - v_reserved then return jsonb_build_object('error', 'insufficient', 'available', v_earned - v_reserved); end if;

  if p_kind = 'cash' then
    insert into public.affiliate_withdrawals (affiliate_id, amount, kind, payout_method, payout_account_name, payout_account_number)
      values (p_user, p_amount, 'cash', v_aff.payout_method, v_aff.payout_account_name, v_aff.payout_account_number)
      returning id into v_id;
    return jsonb_build_object('id', v_id, 'kind', 'cash', 'amount', p_amount);
  end if;

  if p_price_per_energy is null or p_price_per_energy <= 0 then return jsonb_build_object('error', 'bad_kind'); end if;
  v_energy := floor(p_amount / p_price_per_energy);
  if v_energy < 1 then return jsonb_build_object('error', 'below_min', 'min', v_min); end if;
  v_used := v_energy * p_price_per_energy;

  select credit_balance into v_balance from public.app_users where id = p_user for update;
  if not found then return jsonb_build_object('error', 'not_affiliate'); end if;
  insert into public.affiliate_withdrawals (affiliate_id, amount, kind, energy, status, processed_by, processed_at)
    values (p_user, v_used, 'energy', v_energy, 'paid', 'otomatis', now())
    returning id into v_id;
  v_balance := v_balance + v_energy;
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, ref, balance_after)
    values (p_user, v_energy, 'commission', v_id::text, v_balance);
  return jsonb_build_object('id', v_id, 'kind', 'energy', 'amount', v_used, 'energy', v_energy, 'balance', v_balance);
end;
$$;

revoke execute on function public.request_affiliate_payout(uuid, integer, text, integer) from public, anon, authenticated;
grant execute on function public.request_affiliate_payout(uuid, integer, text, integer) to service_role;
