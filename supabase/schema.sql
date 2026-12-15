-- TREND BOX Bangladesh E-Commerce Schema (Supabase PostgreSQL)
-- Run in Supabase SQL Editor

create extension if not exists "pgcrypto";

-- 1. Admin Users (Role-based access for Admin Dashboard)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'support')),
  created_at timestamptz not null default now()
);

-- 2. Products & Variants
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  short_tagline text not null,
  category text not null,
  description text not null,
  image_url text not null,
  base_price_bdt integer not null check (base_price_bdt >= 0),
  compare_at_bdt integer check (compare_at_bdt is null or compare_at_bdt >= base_price_bdt),
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text unique not null,
  label text not null,
  color_hex text,
  price_bdt integer not null check (price_bdt >= 0),
  stock integer not null default 0 check (stock >= 0),
  is_active boolean not null default true
);

-- 3. Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  phone text not null,
  default_district text,
  default_address text,
  created_at timestamptz not null default now()
);

-- 4. Shipping Zones (Bangladesh)
create table if not exists public.shipping_zones (
  id text primary key, -- 'inside_dhaka', 'dhaka_sub', 'outside_dhaka'
  label text not null,
  eta_text text not null,
  fee_bdt integer not null check (fee_bdt >= 0),
  is_active boolean not null default true
);

insert into public.shipping_zones (id, label, eta_text, fee_bdt) values
  ('inside_dhaka', 'Inside Dhaka City', '24-48 Hours', 70),
  ('dhaka_sub', 'Dhaka Sub-Area', '24-72 Hours', 100),
  ('outside_dhaka', 'Outside Dhaka (64 Districts)', '48-72 Hours', 130)
on conflict (id) do nothing;

-- 5. Orders & Order Items
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  phone text not null,
  shipping_zone_id text not null references public.shipping_zones(id),
  district text not null,
  street_address text not null,
  delivery_note text,
  subtotal_bdt integer not null check (subtotal_bdt >= 0),
  discount_bdt integer not null default 0 check (discount_bdt >= 0),
  shipping_bdt integer not null check (shipping_bdt >= 0),
  total_bdt integer not null check (total_bdt >= 0),
  payment_method text not null check (payment_method in ('cod', 'bkash', 'sslcommerz')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  order_status text not null default 'pending_confirmation' check (
    order_status in ('pending_confirmation', 'confirmed', 'packed', 'in_transit', 'delivered', 'cancelled')
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid not null references public.product_variants(id),
  sku text not null,
  product_name text not null,
  variant_label text not null,
  unit_price_bdt integer not null check (unit_price_bdt >= 0),
  quantity integer not null check (quantity > 0)
);

-- 6. Inventory Audit Log
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- 7. Payment Transactions & Courier Shipments
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  gateway text not null check (gateway in ('cod', 'bkash', 'sslcommerz')),
  gateway_trx_id text,
  amount_bdt integer not null,
  status text not null,
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.courier_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('steadfast', 'pathao', 'redx')),
  consignment_id text,
  tracking_code text,
  status text not null default 'pending_dispatch',
  raw_response jsonb,
  created_at timestamptz not null default now()
);

-- 8. Row Level Security (RLS)
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.shipping_zones enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.courier_shipments enable row level security;
alter table public.admin_users enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.payment_transactions enable row level security;

-- Public catalog read
create policy "Public read active products" on public.products for select using (is_active = true);
create policy "Public read active variants" on public.product_variants for select using (is_active = true);
create policy "Public read shipping zones" on public.shipping_zones for select using (is_active = true);

-- Customer owns their records
create policy "Customer read own profile" on public.customers
  for select using (auth.uid() = auth_user_id);

-- Admin full access helper
create policy "Admin manage products" on public.products
  for all using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
create policy "Admin manage variants" on public.product_variants
  for all using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
create policy "Admin manage orders" on public.orders
  for all using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
