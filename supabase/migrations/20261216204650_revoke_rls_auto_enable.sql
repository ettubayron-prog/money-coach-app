-- rls_auto_enable() is a SECURITY DEFINER helper created by the Supabase dashboard.
-- Nobody should call it through the API (/rest/v1/rpc/rls_auto_enable), so close it.
-- It does not exist on a fresh local project, hence the check.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
