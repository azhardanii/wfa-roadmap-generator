alter table public.app_users add column if not exists role text not null default 'member';
alter table public.app_users drop constraint if exists app_users_role_check;
alter table public.app_users add constraint app_users_role_check check (role in ('admin', 'member'));

alter table public.app_users add column if not exists ai_context text;
alter table public.app_users drop constraint if exists app_users_ai_context_len;
alter table public.app_users add constraint app_users_ai_context_len check (ai_context is null or char_length(ai_context) <= 1500);

alter table public.credit_ledger add column if not exists note text;

create table if not exists public.deleted_accounts (
  email text primary key check (email = lower(email)),
  deleted_at timestamptz not null default now()
);
alter table public.deleted_accounts enable row level security;
revoke all on public.deleted_accounts from anon, authenticated;
grant select, insert, update, delete on public.deleted_accounts to service_role;

insert into public.app_users (email, role)
values ('syauqiazhardanii@gmail.com', 'admin'), ('sekolahwfa@gmail.com', 'admin'), ('febyanggun17@gmail.com', 'admin')
on conflict (email) do update set role = 'admin', updated_at = now();

create or replace function public.admin_adjust_credits(p_user uuid, p_delta integer, p_admin_email text, p_note text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare v_balance integer;
begin
  if p_delta = 0 then raise exception 'delta must not be zero'; end if;
  select credit_balance into v_balance from public.app_users where id = p_user for update;
  if v_balance is null then raise exception 'user % not found', p_user; end if;
  v_balance := greatest(0, v_balance + p_delta);
  update public.app_users set credit_balance = v_balance, updated_at = now() where id = p_user;
  insert into public.credit_ledger (user_id, delta, reason, ref, note, balance_after)
    values (p_user, p_delta, 'admin', p_admin_email, nullif(trim(p_note), ''), v_balance);
  return v_balance;
end;
$$;

revoke execute on function public.admin_adjust_credits(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.admin_adjust_credits(uuid, integer, text, text) to service_role;
