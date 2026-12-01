-- Update the one-time owner bootstrap to the academy's approved owner identity.
-- Requires a verified Auth email and refuses if an approved admin already exists.
create or replace function public.bootstrap_initial_admin() returns void
language plpgsql security definer set search_path = '' as $$
declare verified_email text;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in with the approved owner account first' using errcode = '42501';
  end if;
  select lower(u.email) into verified_email
  from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
  if verified_email is distinct from 'kanavugalacademypvtltd@gmail.com' then
    raise exception 'This identity is not approved for initial LMS ownership' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.role = 'ADMIN' and p.status = 'APPROVED') then
    raise exception 'An approved LMS administrator already exists' using errcode = '42501';
  end if;
  update public.profiles
  set role = 'ADMIN', status = 'APPROVED', updated_at = now()
  where id = (select auth.uid()) and lower(email) = verified_email;
  if not found then raise exception 'Owner profile not found'; end if;
  insert into public.audit_events(actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'profile.bootstrap.initial_admin', 'profile', (select auth.uid())::text,
    jsonb_build_object('approved_email', verified_email));
end;
$$;
revoke all on function public.bootstrap_initial_admin() from public, anon;
grant execute on function public.bootstrap_initial_admin() to authenticated;
