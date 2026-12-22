-- Ara: accounts, credit wallet, Lynk.id purchases.
-- The app is free forever; AI actions spend credits. Credits come from a one-time
-- welcome bonus, a small monthly free top-up, and credit packs bought on Lynk.id.
-- Run with `npm run db:migrate` (uses DIRECT_URL) or paste into the Supabase SQL editor.
-- Safe to run more than once, also over the earlier plan-based version.

-- Users ---------------------------------------------------------------------
-- Created by the first Google login or by a paid Lynk.id order, matched by
-- lowercase email (buyers must use the same email as their Google account).
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  full_name text,
  avatar_url text,
  credit_balance integer not null default 0 check (credit_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);
alter table public.app_users add column if not exists credit_balance integer not null default 0;
alter table public.app_users drop column if exists plan;
alter table public.app_users drop column if exists plan_source;
alter table public.app_users drop column if exists plan_started_at;
alter table public.app_users drop column if exists plan_expires_at;

-- Credit ledger: every change to a balance, positive or negative.
-- reason: welcome | monthly_free | purchase | ai | refund | manual
create table if not exists public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  delta integer not null,
  reason text not null,
  action text,
  ref text,
  balance_after integer not null,
  created_at timestamptz not null default now()
);
create index if not exists credit_ledger_user_created_idx on public.credit_ledger (user_id, created_at desc);
create unique index if not exists credit_ledger_one_welcome on public.credit_ledger (user_id) where reason = 'welcome';
create unique index if not exists credit_ledger_purchase_ref on public.credit_ledger (ref) where reason = 'purchase';

-- Lynk.id orders ------------------------------------------------------------
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'lynk',
  ref_id text not null,
  message_id text,
  email text not null,
  customer_name text,
  product_titles text[] not null default '{}',
  amount bigint,
  credits_granted integer not null default 0,
  app_user_id uuid references public.app_users (id) on delete set null,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (provider, ref_id)
);
alter table public.purchases add column if not exists credits_granted integer not null default 0;
alter table public.purchases drop column if exists plan_granted;
alter table public.purchases drop column if exists plan_days;
create index if not exists purchases_email_idx on public.purchases (email);

-- The earlier plan-based version kept usage here; credits replace it.
drop function if exists public.consume_ai_credits(uuid, text, integer, integer, timestamptz, integer, timestamptz);
drop table if exists public.ai_usage;

-- Row Level Security: the browser may read its own user row and ledger only.
-- Every balance change goes through the server (secret key) and the functions below.
alter table public.app_users enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.purchases enable row level security;

drop policy if exists "read own user row" on public.app_users;
create policy "read own user row" on public.app_users
  for select to authenticated using (auth_user_id = (select auth.uid()));

drop policy if exists "read own ledger" on public.credit_ledger;
create policy "read own ledger" on public.credit_ledger
  for select to authenticated
  using (user_id in (select id from public.app_users where auth_user_id = (select auth.uid())));

-- Adds (or with a negative delta, removes) credits and records it. Returns the new balance.
create or replace function public.grant_credits(p_user uuid, p_delta integer, p_reason text, p_ref text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare v_balance integer;
begin
  select credit_balance into v_balance from public.app_users where id = p_user for update;
  if v_balance is null then raise exception 'user % not found', p_user; end if;
  v_balance := greatest(0, v_balance + p_delta);
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, ref, balance_after)
    values (p_user, p_delta, p_reason, p_ref, v_balance);
  return v_balance;
exception when unique_violation then
  -- welcome bonus or purchase already granted
  select credit_balance into v_balance from public.app_users where id = p_user;
  return v_balance;
end;
$$;

-- Tops the balance up to p_amount once per month (no build-up for inactive users).
-- Not in the month the account got its welcome bonus.
create or replace function public.claim_monthly_credits(p_user uuid, p_amount integer, p_month_start timestamptz)
returns integer
language plpgsql security definer set search_path = public
as $$
declare v_balance integer;
begin
  select credit_balance into v_balance from public.app_users where id = p_user for update;
  if v_balance is null then raise exception 'user % not found', p_user; end if;
  if p_amount <= 0 or v_balance >= p_amount then return v_balance; end if;
  -- the welcome bonus counts as the free credits of the month it was given
  if exists (select 1 from public.credit_ledger where user_id = p_user and reason in ('monthly_free', 'welcome') and created_at >= p_month_start) then
    return v_balance;
  end if;
  update public.app_users set credit_balance = p_amount, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, balance_after)
    values (p_user, p_amount - v_balance, 'monthly_free', p_amount);
  return p_amount;
end;
$$;

-- Spends credits for one AI action if the balance and the daily cap allow it.
create or replace function public.spend_credits(
  p_user uuid, p_action text, p_cost integer, p_daily_limit integer, p_day_since timestamptz
)
returns table (allowed boolean, balance integer, today integer, ledger_id bigint)
language plpgsql security definer set search_path = public
as $$
declare
  v_balance integer;
  v_today integer;
  v_id bigint;
begin
  select credit_balance into v_balance from public.app_users where id = p_user for update;
  if v_balance is null then raise exception 'user % not found', p_user; end if;
  select count(*)::integer into v_today from public.credit_ledger
    where user_id = p_user and reason = 'ai' and created_at >= p_day_since;

  if v_balance < p_cost or v_today >= p_daily_limit then
    return query select false, v_balance, v_today, null::bigint;
    return;
  end if;

  v_balance := v_balance - p_cost;
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, action, balance_after)
    values (p_user, -p_cost, 'ai', p_action, v_balance)
    returning id into v_id;
  return query select true, v_balance, v_today + 1, v_id;
end;
$$;

-- Gives back the credits of a failed AI action (once).
create or replace function public.refund_credits(p_ledger_id bigint)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.credit_ledger%rowtype;
  v_balance integer;
begin
  select * into v_row from public.credit_ledger where id = p_ledger_id and reason = 'ai';
  if not found then return null; end if;
  if exists (select 1 from public.credit_ledger where reason = 'refund' and ref = p_ledger_id::text) then
    select credit_balance into v_balance from public.app_users where id = v_row.user_id;
    return v_balance;
  end if;
  select credit_balance into v_balance from public.app_users where id = v_row.user_id for update;
  v_balance := v_balance - v_row.delta;
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = v_row.user_id;
  insert into public.credit_ledger (user_id, delta, reason, action, ref, balance_after)
    values (v_row.user_id, -v_row.delta, 'refund', v_row.action, p_ledger_id::text, v_balance);
  return v_balance;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.grant_credits(uuid, integer, text, text)',
    'public.claim_monthly_credits(uuid, integer, timestamptz)',
    'public.spend_credits(uuid, text, integer, integer, timestamptz)',
    'public.refund_credits(bigint)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
