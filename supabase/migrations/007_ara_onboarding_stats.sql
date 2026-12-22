create unique index if not exists credit_ledger_one_onboarding on public.credit_ledger (user_id) where reason = 'onboarding';

create or replace function public.ara_ts(p text)
returns timestamptz
language plpgsql immutable
as $$
begin
  return p::timestamptz;
exception when others then
  return null;
end;
$$;

create or replace function public.onboarding_progress(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with u as (select auth_user_id from public.app_users where id = p_user),
  items as (
    select r.data from public.user_records r, u
    where r.user_id = u.auth_user_id and r.store = 'items' and not r.deleted and r.data is not null
  ),
  roadmaps as (
    select data from items
    where coalesce(data->>'type', 'roadmap') <> 'vision' and coalesce(data->>'isLegacyStub', 'false') <> 'true'
  )
  select jsonb_build_object(
    'vision', exists (select 1 from items where data->>'type' = 'vision'),
    'roadmap', exists (select 1 from roadmaps),
    'dated', exists (select 1 from roadmaps where data->'timeframe'->>'start' is not null and data->'timeframe'->>'end' is not null),
    'task', exists (select 1 from roadmaps where jsonb_path_exists(data, '$.steps[*].tasks[*] ? (@.completed == true)')),
    'insight', exists (
      select 1 from items
      where jsonb_path_exists(data, '$.insights[0]')
         or jsonb_path_exists(data, '$.roadmapInsights[0]')
         or jsonb_path_exists(data, '$.steps[*].insights[0]')
    )
  );
$$;

create or replace function public.claim_onboarding_bonus(p_user uuid, p_amount integer)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_progress jsonb;
  v_balance integer;
begin
  if exists (select 1 from public.credit_ledger where user_id = p_user and reason = 'onboarding') then
    return jsonb_build_object('status', 'already');
  end if;
  v_progress := public.onboarding_progress(p_user);
  if not (
    (v_progress->>'vision')::boolean and (v_progress->>'roadmap')::boolean and (v_progress->>'dated')::boolean
    and (v_progress->>'task')::boolean and (v_progress->>'insight')::boolean
  ) then
    return jsonb_build_object('status', 'incomplete', 'progress', v_progress);
  end if;
  select credit_balance into v_balance from public.app_users where id = p_user for update;
  if v_balance is null then return jsonb_build_object('status', 'no_user'); end if;
  v_balance := v_balance + p_amount;
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, balance_after) values (p_user, p_amount, 'onboarding', v_balance);
  return jsonb_build_object('status', 'ok', 'energy', p_amount, 'balance', v_balance);
exception when unique_violation then
  return jsonb_build_object('status', 'already');
end;
$$;

create or replace function public.admin_daily_stats(p_days integer)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_days integer := greatest(7, least(coalesce(p_days, 30), 90));
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_from date := v_today - (v_days - 1);
  v_result jsonb;
begin
  with
  days as (select generate_series(v_from, v_today, interval '1 day')::date as day),
  purchases as (
    select (l.created_at at time zone 'Asia/Jakarta')::date as day, l.user_id,
      coalesce(co.price, p.amount, l.delta * 100)::bigint as rupiah
    from public.credit_ledger l
    left join public.credit_orders co on l.ref = 'lynk:' || co.order_id
    left join public.purchases p on l.ref = 'lynk:' || p.ref_id and co.id is null
    where l.reason = 'purchase'
  ),
  ai_spend as (
    select (l.created_at at time zone 'Asia/Jakarta')::date as day, -l.delta as energy, l.id
    from public.credit_ledger l
    where l.reason = 'ai' and not exists (select 1 from public.credit_ledger r where r.reason = 'refund' and r.ref = l.id::text)
  ),
  acts as (
    select a.id as user_id, (coalesce(public.ara_ts(r.data->>'at'), r.server_updated_at) at time zone 'Asia/Jakarta')::date as day, r.data->>'type' as type
    from public.user_records r
    join public.app_users a on a.auth_user_id = r.user_id
    where r.store = 'activity' and not r.deleted
    union all
    select a.id, (r.server_updated_at at time zone 'Asia/Jakarta')::date, null
    from public.user_records r
    join public.app_users a on a.auth_user_id = r.user_id
    where r.store <> 'activity'
    union all
    select l.user_id, (l.created_at at time zone 'Asia/Jakarta')::date, 'ai'
    from public.credit_ledger l where l.reason = 'ai'
  ),
  active as (select distinct user_id, day from acts),
  signups as (
    select id, created_at, (created_at at time zone 'Asia/Jakarta')::date as day, referred_by
    from public.app_users where auth_user_id is not null
  ),
  activated as (
    select s.id, s.day from signups s
    join public.app_users a on a.id = s.id
    where exists (
      select 1 from public.user_records r
      where r.user_id = a.auth_user_id and r.store = 'items' and not r.deleted
        and coalesce(r.data->>'type', 'roadmap') <> 'vision'
        and public.ara_ts(r.data->>'createdAt') <= s.created_at + interval '24 hours'
    )
    and exists (
      select 1 from public.user_records r
      where r.user_id = a.auth_user_id and r.store = 'activity' and not r.deleted
        and r.data->>'type' = 'task_completed'
        and public.ara_ts(r.data->>'at') <= s.created_at + interval '24 hours'
    )
  ),
  per_day as (
    select d.day,
      coalesce((select sum(rupiah) from purchases p where p.day = d.day), 0) as revenue,
      (select count(*) from purchases p where p.day = d.day) as orders,
      coalesce((select sum(energy) from ai_spend s where s.day = d.day), 0) as ai_energy,
      (select count(*) from active a where a.day = d.day) as active_users,
      (select count(*) from signups s where s.day = d.day) as signups,
      (select count(*) from activated x where x.day = d.day) as activated
    from days d
  ),
  cohort as (
    select s.id, s.day,
      exists (select 1 from active a where a.user_id = s.id and a.day = s.day + 1) as d1,
      exists (select 1 from active a where a.user_id = s.id and a.day = s.day + 7) as d7,
      exists (select 1 from active a where a.user_id = s.id and a.day = s.day + 30) as d30
    from signups s
    where s.day >= v_today - 120
  ),
  weekly_checkers as (
    select user_id from acts
    where type = 'task_completed' and day > v_today - 7
    group by user_id having count(distinct day) >= 3
  ),
  mau as (select distinct user_id from active where day > v_today - 30),
  buyers30 as (select distinct user_id from purchases where day > v_today - 30),
  voucher_channels as (
    select v.code,
      count(c.id) as claims,
      count(distinct c.user_id) filter (where exists (select 1 from purchases p where p.user_id = c.user_id and p.day >= (c.claimed_at at time zone 'Asia/Jakarta')::date)) as buyers,
      coalesce((select sum(p.rupiah) from purchases p join public.voucher_claims c2 on c2.user_id = p.user_id and c2.voucher_id = v.id where p.day >= (c2.claimed_at at time zone 'Asia/Jakarta')::date), 0) as revenue
    from public.vouchers v
    left join public.voucher_claims c on c.voucher_id = v.id
    group by v.id, v.code
  ),
  affiliate_channels as (
    select af.code,
      (select count(*) from public.app_users u where u.referred_by = af.user_id) as signups,
      (select count(distinct buyer_id) from public.affiliate_commissions ac where ac.affiliate_id = af.user_id) as buyers,
      coalesce((select sum(amount) from public.affiliate_commissions ac where ac.affiliate_id = af.user_id), 0) as revenue
    from public.affiliates af
    where af.status in ('approved', 'suspended')
  )
  select jsonb_build_object(
    'today', v_today,
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', day, 'revenue', revenue, 'orders', orders, 'aiEnergy', ai_energy,
        'activeUsers', active_users, 'signups', signups, 'activated', activated,
        'activationReady', day <= v_today - 1
      ) order by day), '[]'::jsonb) from per_day),
    'retention', jsonb_build_object(
      'd1', jsonb_build_object('eligible', (select count(*) from cohort where day <= v_today - 1), 'kept', (select count(*) from cohort where day <= v_today - 1 and d1)),
      'd7', jsonb_build_object('eligible', (select count(*) from cohort where day <= v_today - 7), 'kept', (select count(*) from cohort where day <= v_today - 7 and d7)),
      'd30', jsonb_build_object('eligible', (select count(*) from cohort where day <= v_today - 30), 'kept', (select count(*) from cohort where day <= v_today - 30 and d30))
    ),
    'northStar', (select count(*) from weekly_checkers),
    'monthlyActive', (select count(*) from mau),
    'monthlyBuyers', (select count(*) from buyers30 b where b.user_id in (select user_id from mau)),
    'vouchers', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'claims', claims, 'buyers', buyers, 'revenue', revenue) order by claims desc), '[]'::jsonb) from voucher_channels),
    'affiliates', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'signups', signups, 'buyers', buyers, 'revenue', revenue) order by signups desc), '[]'::jsonb) from affiliate_channels)
  ) into v_result;
  return v_result;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.onboarding_progress(uuid)',
    'public.claim_onboarding_bonus(uuid, integer)',
    'public.admin_daily_stats(integer)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
