-- Allow authenticated requests to attempt branch inserts; the existing RLS policy
-- still restricts these inserts to approved LMS administrators.
grant insert on public.branches to authenticated;
