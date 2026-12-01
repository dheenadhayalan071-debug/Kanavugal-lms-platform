-- Batch creation is an administrator setup action. Keep read access governed by
-- batches_read_related and allow only approved admins to create batch records.
drop policy if exists "batches_assigned_staff_manage" on public.batches;
create policy "batches_admin_insert" on public.batches for insert to authenticated
  with check ((select public.is_lms_admin()));
grant insert on public.batches to authenticated;
