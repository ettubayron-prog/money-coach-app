-- Saves an import and its transactions in one step: all of it or none.
-- security invoker: RLS still applies. Sorting and recurring stay in the app.
create function public.commit_import(p_import jsonb, p_rows jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_import uuid := (p_import ->> 'id')::uuid; -- PDF imports already have one
  v_account uuid := (p_import ->> 'account_id')::uuid;
begin
  if v_import is null then
    insert into public.imports (account_id, kind, file_name)
    values (v_account, p_import ->> 'kind', p_import ->> 'file_name')
    returning id into v_import;
  end if;

  update public.imports
  set status = 'saved', account_id = v_account, transactions_detected = (p_import ->> 'detected')::integer
  where id = v_import;
  if not found then raise exception 'Import not found'; end if;

  insert into public.transactions
    (account_id, date, amount, type, original_description, merchant, needs_review, unique_hash, import_id, plaid_transaction_id)
  select v_account, r.date, r.amount, r.type, r.original_description, r.merchant, r.needs_review, r.unique_hash, v_import, r.plaid_transaction_id
  from jsonb_to_recordset(p_rows) as r(
    date date, amount numeric(12,2), type text, original_description text, merchant text,
    needs_review boolean, unique_hash text, plaid_transaction_id text)
  on conflict (user_id, unique_hash) do nothing;

  return v_import;
end $$;

revoke execute on function public.commit_import(jsonb, jsonb) from public, anon;
grant execute on function public.commit_import(jsonb, jsonb) to authenticated, service_role;
