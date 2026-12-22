-- Ara: affiliate program (referral links, tiered commission, withdrawals) and Energy vouchers.
-- Safe to run more than once.

create table if not exists public.affiliate_settings (
  id boolean primary key default true check (id),
  base_rate numeric(5,2) not null default 10 check (base_rate between 0 and 100),
  tiers jsonb not null default '[{"min":50,"rate":15},{"min":100,"rate":20},{"min":200,"rate":25}]',
  min_withdrawal integer not null default 50000 check (min_withdrawal > 0),
  updated_at timestamptz not null default now()
);
insert into public.affiliate_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.affiliates (
  user_id uuid primary key references public.app_users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{4,20}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  base_rate numeric(5,2) not null check (base_rate between 0 and 100),
  tiers jsonb not null,
  note text check (note is null or char_length(note) <= 500),
  admin_note text,
  payout_method text,
  payout_account_name text,
  payout_account_number text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.app_users add column if not exists referred_by uuid references public.app_users (id) on delete set null;
alter table public.app_users add column if not exists referred_at timestamptz;
create index if not exists app_users_referred_by_idx on public.app_users (referred_by) where referred_by is not null;

create table if not exists public.affiliate_commissions (
  id bigint generated always as identity primary key,
  affiliate_id uuid not null references public.affiliates (user_id) on delete cascade,
  buyer_id uuid references public.app_users (id) on delete set null,
  buyer_email text,
  order_ref text not null unique,
  amount integer not null check (amount > 0),
  rate numeric(5,2) not null,
  commission integer not null check (commission >= 0),
  first_purchase boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists affiliate_commissions_aff_idx on public.affiliate_commissions (affiliate_id, created_at desc);
create index if not exists affiliate_commissions_buyer_idx on public.affiliate_commissions (affiliate_id, buyer_id);

create table if not exists public.affiliate_withdrawals (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliates (user_id) on delete cascade,
  amount integer not null check (amount > 0),
  payout_method text not null,
  payout_account_name text not null,
  payout_account_number text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  transfer_ref text,
  admin_note text,
  processed_by text,
  requested_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists affiliate_withdrawals_aff_idx on public.affiliate_withdrawals (affiliate_id, requested_at desc);
create unique index if not exists affiliate_withdrawals_one_pending on public.affiliate_withdrawals (affiliate_id) where status = 'pending';

create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,32}$'),
  energy integer not null check (energy > 0 and energy <= 1000000),
  max_claims integer check (max_claims is null or max_claims > 0),
  expires_at timestamptz,
  active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.voucher_claims (
  id bigint generated always as identity primary key,
  voucher_id uuid not null references public.vouchers (id) on delete cascade,
  user_id uuid references public.app_users (id) on delete set null,
  email text not null check (email = lower(email)),
  energy integer not null,
  claimed_at timestamptz not null default now(),
  unique (voucher_id, email)
);
create index if not exists voucher_claims_user_idx on public.voucher_claims (user_id);

alter table public.affiliate_settings enable row level security;
alter table public.affiliates enable row level security;
alter table public.affiliate_commissions enable row level security;
alter table public.affiliate_withdrawals enable row level security;
alter table public.vouchers enable row level security;
alter table public.voucher_claims enable row level security;
revoke all on public.affiliate_settings, public.affiliates, public.affiliate_commissions, public.affiliate_withdrawals, public.vouchers, public.voucher_claims from anon, authenticated;
grant select, insert, update, delete on public.affiliate_settings, public.affiliates, public.affiliate_commissions, public.affiliate_withdrawals, public.vouchers, public.voucher_claims to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Links a user to an affiliate once, before their first purchase.
create or replace function public.attach_referral(p_user uuid, p_code text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_user public.app_users%rowtype;
  v_aff public.affiliates%rowtype;
begin
  select * into v_user from public.app_users where id = p_user for update;
  if not found then return 'no_user'; end if;
  if v_user.referred_by is not null then return 'already'; end if;
  select * into v_aff from public.affiliates where code = upper(trim(p_code));
  if not found or v_aff.status <> 'approved' then return 'invalid'; end if;
  if v_aff.user_id = p_user then return 'self'; end if;
  if exists (select 1 from public.credit_ledger where user_id = p_user and reason = 'purchase') then return 'existing_buyer'; end if;
  update public.app_users set referred_by = v_aff.user_id, referred_at = now(), updated_at = now() where id = p_user;
  return 'attached';
end;
$$;

-- Records the commission for one paid order (once per order). The buyer counts
-- toward the affiliate's tier on their first paid order only.
create or replace function public.record_affiliate_commission(p_buyer uuid, p_order_ref text, p_amount integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_ref uuid;
  v_email text;
  v_aff public.affiliates%rowtype;
  v_first boolean;
  v_count integer;
  v_rate numeric(5,2);
  v_tier jsonb;
  v_commission integer;
begin
  if p_amount is null or p_amount <= 0 then return null; end if;
  select referred_by, email into v_ref, v_email from public.app_users where id = p_buyer;
  if v_ref is null then return null; end if;
  select * into v_aff from public.affiliates where user_id = v_ref for update;
  if not found or v_aff.status <> 'approved' then return null; end if;
  if exists (select 1 from public.affiliate_commissions where order_ref = p_order_ref) then return null; end if;

  v_first := not exists (select 1 from public.affiliate_commissions where affiliate_id = v_ref and buyer_id = p_buyer);
  select count(*)::integer into v_count from public.affiliate_commissions where affiliate_id = v_ref and first_purchase;
  if v_first then v_count := v_count + 1; end if;

  v_rate := v_aff.base_rate;
  for v_tier in select value from jsonb_array_elements(v_aff.tiers) order by (value->>'min')::integer loop
    if v_count >= (v_tier->>'min')::integer then v_rate := (v_tier->>'rate')::numeric; end if;
  end loop;
  v_commission := floor(p_amount * v_rate / 100);

  insert into public.affiliate_commissions (affiliate_id, buyer_id, buyer_email, order_ref, amount, rate, commission, first_purchase)
    values (v_ref, p_buyer, v_email, p_order_ref, p_amount, v_rate, v_commission, v_first);
  return jsonb_build_object('affiliate', v_ref, 'rate', v_rate, 'commission', v_commission, 'invited', v_count);
end;
$$;

-- Totals per affiliate (one affiliate when p_user is given).
create or replace function public.affiliate_overview(p_user uuid default null)
returns table (user_id uuid, invited bigint, signups bigint, earned bigint, paid bigint, pending bigint)
language sql stable security definer set search_path = public
as $$
  select a.user_id,
    (select count(*) from public.affiliate_commissions c where c.affiliate_id = a.user_id and c.first_purchase),
    (select count(*) from public.app_users u where u.referred_by = a.user_id),
    coalesce((select sum(c.commission) from public.affiliate_commissions c where c.affiliate_id = a.user_id), 0)::bigint,
    coalesce((select sum(w.amount) from public.affiliate_withdrawals w where w.affiliate_id = a.user_id and w.status = 'paid'), 0)::bigint,
    coalesce((select sum(w.amount) from public.affiliate_withdrawals w where w.affiliate_id = a.user_id and w.status = 'pending'), 0)::bigint
  from public.affiliates a
  where p_user is null or a.user_id = p_user;
$$;

-- Reserves the amount from the available commission and queues it for the admin.
create or replace function public.request_affiliate_withdrawal(p_user uuid, p_amount integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_aff public.affiliates%rowtype;
  v_min integer;
  v_earned bigint;
  v_reserved bigint;
  v_id uuid;
begin
  select * into v_aff from public.affiliates where user_id = p_user for update;
  if not found or v_aff.status not in ('approved', 'suspended') then return jsonb_build_object('error', 'not_affiliate'); end if;
  if coalesce(v_aff.payout_method, '') = '' or coalesce(v_aff.payout_account_name, '') = '' or coalesce(v_aff.payout_account_number, '') = '' then
    return jsonb_build_object('error', 'no_payout');
  end if;
  if exists (select 1 from public.affiliate_withdrawals where affiliate_id = p_user and status = 'pending') then
    return jsonb_build_object('error', 'pending_exists');
  end if;
  select min_withdrawal into v_min from public.affiliate_settings where id;
  if p_amount is null or p_amount < coalesce(v_min, 1) then return jsonb_build_object('error', 'below_min', 'min', v_min); end if;
  select coalesce(sum(commission), 0) into v_earned from public.affiliate_commissions where affiliate_id = p_user;
  select coalesce(sum(amount), 0) into v_reserved from public.affiliate_withdrawals where affiliate_id = p_user and status in ('pending', 'paid');
  if p_amount > v_earned - v_reserved then return jsonb_build_object('error', 'insufficient', 'available', v_earned - v_reserved); end if;
  insert into public.affiliate_withdrawals (affiliate_id, amount, payout_method, payout_account_name, payout_account_number)
    values (p_user, p_amount, v_aff.payout_method, v_aff.payout_account_name, v_aff.payout_account_number)
    returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- Claims a voucher once per email and adds its Energy.
create or replace function public.claim_voucher(p_user uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v public.vouchers%rowtype;
  v_email text;
  v_used integer;
  v_balance integer;
begin
  select * into v from public.vouchers where code = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if not v.active then return jsonb_build_object('status', 'inactive'); end if;
  if v.expires_at is not null and now() > v.expires_at then return jsonb_build_object('status', 'expired'); end if;
  select email, credit_balance into v_email, v_balance from public.app_users where id = p_user for update;
  if v_email is null then return jsonb_build_object('status', 'no_user'); end if;
  if exists (select 1 from public.voucher_claims where voucher_id = v.id and email = v_email) then
    return jsonb_build_object('status', 'already');
  end if;
  select count(*)::integer into v_used from public.voucher_claims where voucher_id = v.id;
  if v.max_claims is not null and v_used >= v.max_claims then return jsonb_build_object('status', 'used_up'); end if;

  insert into public.voucher_claims (voucher_id, user_id, email, energy) values (v.id, p_user, v_email, v.energy);
  v_balance := v_balance + v.energy;
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, ref, note, balance_after)
    values (p_user, v.energy, 'voucher', v.code, null, v_balance);
  return jsonb_build_object('status', 'ok', 'energy', v.energy, 'balance', v_balance, 'code', v.code);
end;
$$;

create or replace function public.admin_alerts()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'affiliates', (select count(*) from public.affiliates where status = 'pending'),
    'withdrawals', (select count(*) from public.affiliate_withdrawals where status = 'pending')
  );
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.attach_referral(uuid, text)',
    'public.record_affiliate_commission(uuid, text, integer)',
    'public.affiliate_overview(uuid)',
    'public.request_affiliate_withdrawal(uuid, integer)',
    'public.claim_voucher(uuid, text)',
    'public.admin_alerts()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
