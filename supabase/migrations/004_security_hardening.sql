-- TrendBox security hardening. Apply after migrations 002 and 003.
-- Keep operational/audit/payment data inaccessible to anonymous clients.

alter table public.orders
  add column if not exists discount_bdt integer not null default 0
  check (discount_bdt >= 0);

alter table public.admin_users enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.payment_transactions enable row level security;

-- Admin membership may be read only by the member themselves and is never
-- writable through client-side table access (membership provisioning is trusted).
drop policy if exists "Admin users read own membership" on public.admin_users;
create policy "Admin users read own membership" on public.admin_users
  for select to authenticated using (user_id = auth.uid());

-- Audit and gateway records: administrators only.
drop policy if exists "Admin read inventory movements" on public.inventory_movements;
create policy "Admin read inventory movements" on public.inventory_movements
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

drop policy if exists "Admin manage payment transactions" on public.payment_transactions;
create policy "Admin manage payment transactions" on public.payment_transactions
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Explicitly remove direct anonymous/authenticated writes. Order creation remains
-- through the SECURITY DEFINER RPC; service-role integrations bypass RLS.
revoke insert, update, delete on public.orders from anon, authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;
revoke insert, update, delete on public.inventory_movements from anon, authenticated;
revoke insert, update, delete on public.payment_transactions from anon, authenticated;
revoke insert, update, delete on public.courier_shipments from anon, authenticated;
revoke insert, update, delete on public.admin_users from anon, authenticated;
