-- Starter settings and the 9 starter categories for each user.
-- Runs automatically for new users, and once now for users that already exist.

create function public.seed_user_defaults(uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id, alert_email)
  select uid, u.email from auth.users u where u.id = uid
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, name, monthly_budget, neutral_color, sort_order)
  values
    (uid, 'Food and groceries',                  200, '#171717', 1),
    (uid, 'Eating out',                          100, '#262626', 2),
    (uid, 'Transportation (MetroCard/OMNY)',     132, '#404040', 3),
    (uid, 'School',                               50, '#525252', 4),
    (uid, 'Phone',                                40, '#737373', 5),
    (uid, 'Subscriptions',                        25, '#a3a3a3', 6),
    (uid, 'Clothing and personal care',           50, '#d4d4d4', 7),
    (uid, 'Fun',                                  60, '#e5e5e5', 8),
    (uid, 'Other',                                40, '#f5f5f5', 9)
  on conflict (user_id, name) do nothing;
end;
$$;

-- Only the database itself may call this, not the app.
revoke execute on function public.seed_user_defaults(uuid) from public, anon, authenticated;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_user_defaults(new.id);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- You already exist (created by hand in the dashboard), so seed you now.
select public.seed_user_defaults(id) from auth.users;
