-- Phase (c2): automatic bank sync through Plaid.

-- One row per bank login you connect (e.g. "Chase").
-- access_token is Plaid's key to read that bank (read-only). It's stored
-- encrypted with TOKEN_ENCRYPTION_KEY, and the logged-in app gets NO access
-- to this table at all: only server code using the service role reads it,
-- after checking who you are.
create table if not exists public.bank_connections (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  item_id          text not null unique,
  access_token     text not null,
  institution_name text,
  -- Plaid account id → Money Coach account id, e.g. {"abc123": "<uuid>"}.
  account_map      jsonb not null default '{}'::jsonb,
  -- Where the last sync stopped, so the next one only gets new transactions.
  cursor           text,
  last_synced_at   timestamptz,
  last_error       text,
  created_at       timestamptz not null default now()
);

alter table public.bank_connections enable row level security;
-- No policy and no grant for "authenticated": only service_role can use it.
grant all on public.bank_connections to service_role;

-- Synced transactions go through the normal import path, as kind "bank".
alter table public.imports drop constraint if exists imports_kind_check;
alter table public.imports add constraint imports_kind_check check (kind in ('csv', 'excel', 'pdf', 'bank'));
