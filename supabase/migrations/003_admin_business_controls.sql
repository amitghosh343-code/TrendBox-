create policy "Admin manage shipping zones" on public.shipping_zones
  for all using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "Admin read order items" on public.order_items
  for select using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
