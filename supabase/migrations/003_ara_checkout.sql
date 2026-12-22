-- Ara: in-app credit checkout through the Lynk.id Open API.
-- One row per buyer intent. The server creates the Lynk.id order, shows the
-- payment code in the app, and adds the credits once the order is PAID
-- (webhook, or a status check while the app waits). Server-only table.
-- Safe to run more than once.

create table if not exists public.credit_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users (id) on delete cascade,
  -- Sent to Lynk.id as Idempotency-Key: a retry never makes a second order.
  idempotency_key text not null unique,
  pack text not null,
  credits integer not null check (credits > 0),
  price integer not null check (price > 0),
  payment_method text not null,
  -- The exact body sent to POST /v1/checkouts, resent unchanged on retry.
  request jsonb not null,
  -- CREATING: not yet accepted by Lynk.id; PROCESSING: Lynk.id answered 202.
  status text not null default 'CREATING'
    check (status in ('CREATING', 'PROCESSING', 'PENDING', 'PAID', 'EXPIRED', 'FAILED')),
  checkout_id text,
  order_id text unique,
  grand_total integer,
  expires_at timestamptz,
  va_number text,
  qr_string text,
  payment_url text,
  error_code text,
  error_message text,
  balance_after integer,
  paid_at timestamptz,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists credit_orders_user_created_idx on public.credit_orders (user_id, created_at desc);
create index if not exists credit_orders_open_idx on public.credit_orders (status) where status in ('CREATING', 'PROCESSING', 'PENDING');

-- No policies: only the server (secret key) reads or writes orders.
alter table public.credit_orders enable row level security;
revoke all on public.credit_orders from anon, authenticated;
