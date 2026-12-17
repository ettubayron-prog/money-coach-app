-- Money Coach: core tables.
-- Every table has user_id, and Row Level Security (RLS) only lets the
-- logged-in user see and change their own rows.
-- Money is numeric(12,2): exact cents, no floating-point rounding.
-- Transaction amounts are always positive; `type` says which direction.

-- ───────────────────────── settings ─────────────────────────
create table public.user_settings (
  user_id           uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  hourly_rate       numeric(10,2) not null default 19.25,
  -- Used only when a paycheck is logged without the real net amount.
  -- Updated to your real average after 2 paychecks with real net amounts.
  take_home_percent numeric(5,2)  not null default 82 check (take_home_percent > 0 and take_home_percent <= 100),
  time_zone         text          not null default 'America/New_York',
  alert_email       text,
  created_at        timestamptz   not null default now()
);

-- ───────────────────────── accounts ─────────────────────────
create table public.accounts (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                   text not null,
  type                   text not null check (type in ('checking', 'credit', 'cash', 'savings')),
  statement_closing_day  smallint check (statement_closing_day between 1 and 31),
  payment_due_day        smallint check (payment_due_day between 1 and 31),
  credit_limit           numeric(12,2) check (credit_limit is null or (type = 'credit' and credit_limit > 0)),
  -- Checking/savings/cash: money you have. Credit: money you owe.
  current_balance        numeric(12,2) not null default 0,
  -- Only ever the last 4 digits, never a full card number.
  last4                  text check (last4 ~ '^[0-9]{4}$'),
  last_statement_balance numeric(12,2),
  last_statement_date    date,
  created_at             timestamptz not null default now()
);

-- ──────────────────────── categories ────────────────────────
create table public.categories (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null,
  monthly_budget numeric(12,2) not null default 0 check (monthly_budget >= 0),
  neutral_color  text not null default '#737373',
  sort_order     smallint not null default 0,
  created_at     timestamptz not null default now(),
  unique (user_id, name)
);

-- ───────────────────────── imports ──────────────────────────
create table public.imports (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id            uuid references public.accounts (id) on delete set null,
  kind                  text not null check (kind in ('csv', 'excel', 'pdf')),
  file_name             text not null,
  storage_path          text,
  status                text not null default 'pending' check (status in ('pending', 'preview', 'saved', 'failed')),
  transactions_detected integer not null default 0,
  error                 text,
  created_at            timestamptz not null default now()
);

-- ─────────────────────── transactions ───────────────────────
create table public.transactions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id           uuid not null references public.accounts (id) on delete cascade,
  date                 date not null,
  original_description text not null,
  merchant             text not null,
  amount               numeric(12,2) not null check (amount > 0),
  -- 'transfer' = money moving between your own accounts (e.g. paying the card
  -- from checking). It isn't spending or income, so budgets ignore it.
  type                 text not null check (type in ('expense', 'income', 'transfer')),
  category_id          uuid references public.categories (id) on delete set null,
  needs_review         boolean not null default false,
  is_recurring         boolean not null default false,
  unique_hash          text not null,
  -- Deleting an import removes the transactions it created (one-step undo).
  import_id            uuid references public.imports (id) on delete cascade,
  created_at           timestamptz not null default now(),
  unique (user_id, unique_hash)
);
create index transactions_user_date_idx on public.transactions (user_id, date desc);
create index transactions_review_idx on public.transactions (user_id) where needs_review;

-- ─────────────────── categorization rules ───────────────────
create table public.categorization_rules (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text_pattern text not null,
  category_id  uuid not null references public.categories (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, text_pattern)
);

-- ───────────────────────── paychecks ────────────────────────
create table public.paychecks (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pay_date         date not null,
  hours_worked     numeric(6,2) not null check (hours_worked > 0),
  gross_amount     numeric(12,2) not null check (gross_amount > 0),
  net_amount       numeric(12,2) not null check (net_amount > 0),
  -- true = net was estimated from take_home_percent, not read from a pay stub.
  net_is_estimated boolean not null default false,
  account_id       uuid references public.accounts (id) on delete set null,
  transaction_id   uuid references public.transactions (id) on delete set null,
  created_at       timestamptz not null default now()
);

-- ─────────────────────── savings goals ──────────────────────
create table public.savings_goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null,
  target_amount  numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0 check (current_amount >= 0),
  target_date    date not null,
  created_at     timestamptz not null default now()
);

-- ──────────────────── scheduled payments ────────────────────
create table public.scheduled_payments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null,
  amount        numeric(12,2) not null check (amount > 0),
  frequency     text not null check (frequency in ('monthly', 'yearly', 'once')),
  next_due_date date not null,
  -- The account the money comes out of (used to check if it covers the payment).
  account_id    uuid references public.accounts (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- ───────────────────── AI usage + alerts ────────────────────
create table public.ai_usage (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature            text not null,
  model              text not null,
  input_tokens       integer not null default 0,
  output_tokens      integer not null default 0,
  cache_read_tokens  integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd           numeric(10,6) not null default 0,
  created_at         timestamptz not null default now()
);
create index ai_usage_user_date_idx on public.ai_usage (user_id, created_at desc);

-- One row per email sent, so the daily cron never sends the same alert twice.
create table public.alerts_sent (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  alert_key text not null,
  sent_at   timestamptz not null default now(),
  unique (user_id, alert_key)
);

-- ─────────────────────── RLS + access ───────────────────────
-- "Automatically expose new tables" is off, so we grant access explicitly.
-- anon (logged-out visitors) gets nothing.
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_settings', 'accounts', 'categories', 'imports', 'transactions',
    'categorization_rules', 'paychecks', 'savings_goals', 'scheduled_payments',
    'ai_usage', 'alerts_sent'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Only the cron jobs (service_role) record sent alerts; the app can just read them.
revoke insert, update, delete on public.alerts_sent from authenticated;
