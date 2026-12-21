-- One purchase split between categories (e.g. a Target run: food + school).
-- The parts must add up to the purchase. No parts = the purchase's own category.

alter table public.transactions add unique (id, user_id);

create table public.transaction_splits (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  category_id    uuid references public.categories (id) on delete set null,
  amount         numeric(12,2) not null check (amount > 0),
  -- With user_id in the key, nobody can attach a part to another user's purchase.
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade
);
create index transaction_splits_tx_idx on public.transaction_splits (transaction_id);

alter table public.transaction_splits enable row level security;
create policy "own rows" on public.transaction_splits for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.transaction_splits to authenticated;
grant all on public.transaction_splits to service_role;

-- Checked at commit, so several parts can be written in one go.
create function public.check_split_sum() returns trigger
language plpgsql set search_path = '' as $$
declare
  tx uuid := coalesce(new.transaction_id, old.transaction_id);
begin
  if exists (
    select 1 from public.transactions t
    join public.transaction_splits s on s.transaction_id = t.id
    where t.id = tx
    group by t.id, t.amount
    having sum(s.amount) <> t.amount
  ) then
    raise exception 'The parts must add up to the purchase';
  end if;
  return null;
end $$;

create constraint trigger transaction_splits_sum
  after insert or update or delete on public.transaction_splits
  deferrable initially deferred
  for each row execute function public.check_split_sum();

-- A changed amount (e.g. the bank adds a tip) makes the old parts wrong: drop them.
create function public.drop_stale_splits() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.transaction_splits where transaction_id = new.id;
  return null;
end $$;

create trigger transactions_drop_stale_splits
  after update of amount on public.transactions
  for each row when (old.amount is distinct from new.amount)
  execute function public.drop_stale_splits();

-- Replaces a purchase's parts in one step. An empty list removes the split.
-- security invoker: RLS still applies, so only your own purchases and categories.
create function public.set_splits(p_transaction_id uuid, p_splits jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  largest uuid;
begin
  perform 1 from public.transactions where id = p_transaction_id and type = 'expense' for update;
  if not found then raise exception 'Purchase not found'; end if;

  delete from public.transaction_splits where transaction_id = p_transaction_id;
  if jsonb_array_length(p_splits) = 0 then return; end if;
  if jsonb_array_length(p_splits) < 2 then raise exception 'A split needs at least two parts'; end if;

  -- The join drops categories that aren't yours, so the sum check then fails.
  insert into public.transaction_splits (transaction_id, category_id, amount)
  select p_transaction_id, c.id, s.amount
  from jsonb_to_recordset(p_splits) as s(category_id uuid, amount numeric(12,2))
  join public.categories c on c.id = s.category_id;
  if (select count(*) from public.transaction_splits where transaction_id = p_transaction_id)
     <> jsonb_array_length(p_splits) then
    raise exception 'Unknown category';
  end if;

  select category_id into largest from public.transaction_splits
  where transaction_id = p_transaction_id order by amount desc limit 1;
  update public.transactions set category_id = largest, needs_review = false where id = p_transaction_id;
end $$;

revoke execute on function public.set_splits(uuid, jsonb) from public, anon;
grant execute on function public.set_splits(uuid, jsonb) to authenticated, service_role;
