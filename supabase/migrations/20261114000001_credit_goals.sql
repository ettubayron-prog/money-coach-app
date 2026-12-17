-- Phase (h): credit goals.
-- Your credit score history, the cards you have and the one you're aiming
-- for (details typed in from the issuer's own page), and reminders.

-- Score you check yourself (Chase Credit Journey, Credit Karma…), once a month.
create table if not exists public.credit_scores (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scored_on  date not null,
  score      smallint not null check (score between 300 and 850),
  source     text,
  created_at timestamptz not null default now()
);
create index if not exists credit_scores_user_date_idx on public.credit_scores (user_id, scored_on desc);

-- A card you have ("current") or the one you chose as your goal ("target").
-- Rewards are percent cash back: base_rate for everything, plus per-category
-- rates as [{"category_id": "…", "rate": 3}]. Nothing here is filled in by
-- the app: you copy it from the issuer's page and note the date you checked.
create table if not exists public.card_profiles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  role        text not null check (role in ('current', 'target')),
  annual_fee  numeric(10,2) not null default 0 check (annual_fee >= 0),
  base_rate   numeric(5,2) not null default 1 check (base_rate >= 0 and base_rate <= 20),
  rates       jsonb not null default '[]'::jsonb,
  url         text,
  verified_on date,
  opened_on   date,
  notes       text,
  created_at  timestamptz not null default now()
);

-- Things to do on a date ("6 months since opening: I may ask for a higher limit").
create table if not exists public.credit_reminders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title      text not null,
  remind_on  date not null,
  done       boolean not null default false,
  created_at timestamptz not null default now()
);

-- Your own checklist targets.
alter table public.user_settings
  add column if not exists credit_target_score smallint check (credit_target_score is null or credit_target_score between 300 and 850),
  add column if not exists credit_util_target  smallint not null default 10 check (credit_util_target between 1 and 100),
  add column if not exists credit_months_open  smallint not null default 12 check (credit_months_open between 0 and 120);

do $$
declare
  t text;
begin
  foreach t in array array['credit_scores', 'card_profiles', 'credit_reminders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
