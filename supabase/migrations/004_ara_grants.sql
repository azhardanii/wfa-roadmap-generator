-- Ara: table privileges for the Data API.
-- Newer Supabase projects no longer grant API roles access to tables created in
-- SQL, so every table the app or server uses is granted here explicitly.
-- Row Level Security still decides which rows each role sees.
-- Safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

-- Server (secret key): full access to the account, wallet and order tables.
grant select, insert, update, delete on public.app_users, public.credit_ledger, public.purchases, public.credit_orders to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Signed-in users: read their own account and ledger (RLS "read own" policies).
grant select on public.app_users, public.credit_ledger to authenticated;
revoke insert, update, delete on public.app_users, public.credit_ledger, public.purchases, public.credit_orders from authenticated;
revoke all on public.app_users, public.credit_ledger, public.purchases, public.credit_orders from anon;

-- Cloud sync: users read and write their own records (RLS limits rows to auth.uid()).
grant select, insert, update, delete on public.user_records to authenticated;
grant select, insert, update, delete on public.user_records to service_role;
revoke all on public.user_records from anon;
