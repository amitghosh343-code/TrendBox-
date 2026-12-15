-- Grant authenticated TREND BOX admins permission to record & read courier shipments
drop policy if exists "Admin manage courier shipments" on public.courier_shipments;
create policy "Admin manage courier shipments" on public.courier_shipments
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

grant select, insert, update on public.courier_shipments to authenticated;
