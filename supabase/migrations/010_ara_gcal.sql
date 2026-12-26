create table if not exists public.gcal_links (
  user_id uuid primary key references public.app_users (id) on delete cascade,
  auth_user_id uuid not null,
  google_email text,
  refresh_token_enc text not null,
  calendar_id text,
  app_origin text,
  status text not null default 'active' check (status in ('active', 'revoked', 'error')),
  pending boolean not null default true,
  last_sync_at timestamptz,
  last_error text,
  events_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gcal_links_auth_idx on public.gcal_links (auth_user_id);
alter table public.gcal_links enable row level security;
revoke all on public.gcal_links from anon, authenticated;
grant select, insert, update, delete on public.gcal_links to service_role;

create or replace function public.gcal_due_links(p_limit integer default 20)
returns setof public.gcal_links
language sql stable security definer set search_path = public
as $$
  select l.*
  from public.gcal_links l
  where l.status = 'active'
    and (
      l.pending
      or l.last_sync_at is null
      or exists (
        select 1 from public.user_records r
        where r.user_id = l.auth_user_id
          and r.store = 'items'
          and r.server_updated_at > l.last_sync_at
      )
    )
  order by l.last_sync_at nulls first
  limit greatest(1, least(p_limit, 100));
$$;
revoke all on function public.gcal_due_links(integer) from public, anon, authenticated;
grant execute on function public.gcal_due_links(integer) to service_role;
