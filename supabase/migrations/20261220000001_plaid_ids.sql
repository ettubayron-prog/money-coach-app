-- The bank's own id for a synced transaction, so a later change or removal
-- finds the right row. Empty for hand entries and file imports.
alter table public.transactions add column plaid_transaction_id text;
create unique index transactions_plaid_id_idx on public.transactions (user_id, plaid_transaction_id)
  where plaid_transaction_id is not null;
