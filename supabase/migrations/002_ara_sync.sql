-- Ara: cloud copy of each user's data (roadmaps, vision boards, folders, photos,
-- activity log, cached insights, settings). The browser keeps a local copy and
-- syncs every change here directly with the user's own login (RLS), and listens
-- to Realtime so other devices update live.

create table if not exists public.user_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  store text not null check (store in ('items', 'folders', 'images', 'activity', 'insightCache', 'settings')),
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  -- when the user made the change (device clock); the newest change wins
  updated_at timestamptz not null,
  -- when the server stored it; used as the pull cursor
  server_updated_at timestamptz not null default now(),
  primary key (user_id, store, id)
);
create index if not exists user_records_user_server_updated_idx on public.user_records (user_id, server_updated_at);

create or replace function public.touch_user_record()
returns trigger language plpgsql as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;
drop trigger if exists user_records_touch on public.user_records;
create trigger user_records_touch before insert or update on public.user_records
  for each row execute function public.touch_user_record();

alter table public.user_records enable row level security;
drop policy if exists "own records select" on public.user_records;
drop policy if exists "own records insert" on public.user_records;
drop policy if exists "own records update" on public.user_records;
drop policy if exists "own records delete" on public.user_records;
create policy "own records select" on public.user_records for select to authenticated using (user_id = (select auth.uid()));
create policy "own records insert" on public.user_records for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own records update" on public.user_records for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own records delete" on public.user_records for delete to authenticated using (user_id = (select auth.uid()));

-- Batch upsert that never lets an older change overwrite a newer one
-- (e.g. a phone that was offline syncing stale edits). Runs as the caller, so RLS applies.
create or replace function public.upsert_user_records(p_records jsonb)
returns integer
language sql security invoker set search_path = public
as $$
  with incoming as (
    select r.store, r.id, r.data, coalesce(r.deleted, false) as deleted, r.updated_at
    from jsonb_to_recordset(p_records) as r(store text, id text, data jsonb, deleted boolean, updated_at timestamptz)
  ), written as (
    insert into public.user_records as t (user_id, store, id, data, deleted, updated_at)
    select auth.uid(), store, id, case when deleted then null else data end, deleted, updated_at from incoming
    on conflict (user_id, store, id) do update
      set data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at
      where excluded.updated_at >= t.updated_at
    returning 1
  )
  select count(*)::integer from written;
$$;
grant execute on function public.upsert_user_records(jsonb) to authenticated;

-- Realtime: stream changes of this table (RLS still decides who receives what).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_records'
  ) then
    alter publication supabase_realtime add table public.user_records;
  end if;
end $$;

-- Photos: private bucket, one folder per user (<auth uid>/<image id>).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-images', 'user-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "own images select" on storage.objects;
drop policy if exists "own images insert" on storage.objects;
drop policy if exists "own images update" on storage.objects;
drop policy if exists "own images delete" on storage.objects;
create policy "own images select" on storage.objects for select to authenticated
  using (bucket_id = 'user-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'user-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images update" on storage.objects for update to authenticated
  using (bucket_id = 'user-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'user-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
