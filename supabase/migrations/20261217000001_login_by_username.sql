-- Resolve a user's email from their username for username-based sign-in.
-- Passwords remain managed by Supabase Auth; this RPC only maps username -> email.

create or replace function public.resolve_login_email(p_identifier text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select email
  from public.profiles
  where username is not null
    and lower(username) = lower(trim(p_identifier))
  limit 1;
$$;

revoke all on function public.resolve_login_email(text) from public;
grant execute on function public.resolve_login_email(text) to anon, authenticated;
