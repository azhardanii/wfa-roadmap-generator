-- Ara: accounts, Lynk.id purchases and AI credit usage.
-- Run with `npm run db:migrate` (uses DIRECT_URL) or paste into the Supabase SQL editor.
-- Safe to run more than once.

-- Users ---------------------------------------------------------------------
-- A row is created either by the first Google login or by a paid Lynk.id order
-- (whichever comes first). Rows are matched by lowercase email, so buyers must
-- use the same email on Lynk.id as their Google account.
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  full_name text,
  avatar_url text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_source text,
  plan_started_at timestamptz,
  plan_expires_at timestamptz, -- null with plan 'pro' = never expires
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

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
  plan_granted text,
  plan_days integer, -- null = lifetime
  app_user_id uuid references public.app_users (id) on delete set null,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (provider, ref_id)
);
create index if not exists purchases_email_idx on public.purchases (email);

-- AI credit ledger ----------------------------------------------------------
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  action text not null,
  credits integer not null check (credits >= 0),
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

-- Row Level Security: the browser only ever reads its own user row.
-- Everything else goes through the server with the secret key.
alter table public.app_users enable row level security;
alter table public.purchases enable row level security;
alter table public.ai_usage enable row level security;

drop policy if exists "read own user row" on public.app_users;
create policy "read own user row" on public.app_users
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

-- Atomically checks the monthly credit limit and the daily action cap, then
-- records the usage. Locks the user row so parallel requests cannot overspend.
create or replace function public.consume_ai_credits(
  p_user uuid,
  p_action text,
  p_cost integer,
  p_limit integer,
  p_since timestamptz,
  p_daily_limit integer,
  p_day_since timestamptz
)
returns table (allowed boolean, used integer, today integer, usage_id bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
  v_today integer;
  v_id bigint;
begin
  perform 1 from public.app_users where id = p_user for update;

  select coalesce(sum(credits), 0)::integer into v_used
    from public.ai_usage where user_id = p_user and created_at >= p_since;
  select count(*)::integer into v_today
    from public.ai_usage where user_id = p_user and created_at >= p_day_since;

  if v_used + p_cost > p_limit or v_today >= p_daily_limit then
    return query select false, v_used, v_today, null::bigint;
    return;
  end if;

  insert into public.ai_usage (user_id, action, credits)
    values (p_user, p_action, p_cost)
    returning id into v_id;

  return query select true, v_used + p_cost, v_today + 1, v_id;
end;
$$;

revoke execute on function public.consume_ai_credits(uuid, text, integer, integer, timestamptz, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.consume_ai_credits(uuid, text, integer, integer, timestamptz, integer, timestamptz) to service_role;
