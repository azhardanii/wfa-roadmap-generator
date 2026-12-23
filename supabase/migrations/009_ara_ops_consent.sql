create table if not exists public.app_settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select, insert, update, delete on public.app_settings to service_role;

alter table public.app_users add column if not exists terms_accepted_at timestamptz;
alter table public.app_users add column if not exists terms_version text;

do $$
begin
  if not exists (select 1 from public.app_settings where key = 'consent_backfill_done') then
    update public.app_users
      set terms_accepted_at = coalesce(last_login_at, created_at), terms_version = 'sebelum-2026-12-23'
      where terms_accepted_at is null;
    insert into public.app_settings (key, value, updated_by) values ('consent_backfill_done', 'true'::jsonb, 'migration 009');
  end if;
end $$;

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  ledger_id bigint,
  action text not null,
  model text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  attempts integer not null default 0,
  cost_usd numeric(12, 6),
  ok boolean not null default true,
  duration_ms integer,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_created_idx on public.ai_usage (created_at desc);
create index if not exists ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
grant select, insert, update, delete on public.ai_usage to service_role;
grant usage, select on sequence public.ai_usage_id_seq to service_role;

create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  remind_hour smallint not null default 7 check (remind_hour between 0 and 23),
  last_sent_on date,
  failures integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_hour_idx on public.push_subscriptions (remind_hour);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;
grant usage, select on sequence public.push_subscriptions_id_seq to service_role;

create or replace function public.ai_usage_daily(p_since timestamptz)
returns table (day date, action text, calls bigint, input_tokens bigint, output_tokens bigint, cost_usd numeric, failed bigint)
language sql stable security definer set search_path = public
as $$
  select (created_at at time zone 'Asia/Jakarta')::date as day, action, count(*), sum(input_tokens), sum(output_tokens), sum(cost_usd), count(*) filter (where not ok)
  from public.ai_usage
  where created_at >= p_since
  group by 1, 2
  order by 1, 2;
$$;

create or replace function public.ai_usage_top_users(p_since timestamptz, p_limit integer default 20)
returns table (user_id uuid, email text, calls bigint, input_tokens bigint, output_tokens bigint, cost_usd numeric)
language sql stable security definer set search_path = public
as $$
  select u.id, u.email, count(*), sum(a.input_tokens), sum(a.output_tokens), sum(a.cost_usd)
  from public.ai_usage a join public.app_users u on u.id = a.user_id
  where a.created_at >= p_since
  group by u.id, u.email
  order by sum(a.input_tokens + a.output_tokens) desc
  limit greatest(1, least(p_limit, 100));
$$;

revoke execute on function public.ai_usage_daily(timestamptz) from public, anon, authenticated;
grant execute on function public.ai_usage_daily(timestamptz) to service_role;
revoke execute on function public.ai_usage_top_users(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.ai_usage_top_users(timestamptz, integer) to service_role;
