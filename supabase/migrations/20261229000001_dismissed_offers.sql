-- Offers you marked "Not for me". They are never suggested again.
create table public.dismissed_offers (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  offer_id text not null,
  unique (user_id, offer_id)
);

alter table public.dismissed_offers enable row level security;
create policy "own rows" on public.dismissed_offers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, delete on public.dismissed_offers to authenticated;
grant all on public.dismissed_offers to service_role;
