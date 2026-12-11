-- TREND BOX: Seed Real Ladies' Bags + 10% Combo Discount RPC
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/iepfyaqebowpzgxnfxow/sql/new

-- 1. Ensure discount_bdt column exists on orders
alter table public.orders
  add column if not exists discount_bdt integer not null default 0 check (discount_bdt >= 0);

-- 2. Deactivate any old demo products/variants safely
update public.product_variants
set is_active = false
where sku not like 'TB-BAG-%';

update public.products
set is_active = false
where slug not in ('two-tone-patchwork-crossbody-bag', 'mini-saddle-bag-fur-ball-charm');

-- 3. Upsert the 2 Real Ladies' Bag Products (৳650 each, 20 stock per color)
with p1 as (
  insert into public.products (
    slug, name, short_tagline, category, description, image_url,
    base_price_bdt, compare_at_bdt, is_featured, is_active
  ) values (
    'two-tone-patchwork-crossbody-bag',
    'Two-Tone Patchwork Crossbody & Top-Handle Bag',
    '4 Colors • Detachable Strap • 10% Off on Any 2+ Bags',
    'Crossbody & Top-Handle',
    'Stylish Korean-inspired two-tone patchwork ladies'' bag crafted with textured suede-finish panels and smooth PU leather. Carry it by the top handle or wear it as an adjustable crossbody for university, office, or casual outings.',
    '/images/bag_pw_brown.jpg',
    650,
    890,
    true,
    true
  )
  on conflict (slug) do update set
    name = excluded.name,
    short_tagline = excluded.short_tagline,
    category = excluded.category,
    description = excluded.description,
    image_url = excluded.image_url,
    base_price_bdt = excluded.base_price_bdt,
    compare_at_bdt = excluded.compare_at_bdt,
    is_featured = true,
    is_active = true
  returning id
)
insert into public.product_variants (product_id, sku, label, color_hex, price_bdt, stock, is_active)
select id, v.sku, v.label, v.color_hex, 650, 20, true
from p1,
(values
  ('TB-BAG-PW-BRN', 'Coffee Brown', '#6b3e26'),
  ('TB-BAG-PW-BLK', 'Classic Black', '#18181b'),
  ('TB-BAG-PW-WHT', 'Cream White', '#f5f2eb'),
  ('TB-BAG-PW-BLU', 'Dusty Sky Blue', '#6c8ea4')
) as v(sku, label, color_hex)
on conflict (sku) do update set
  product_id = excluded.product_id,
  label = excluded.label,
  color_hex = excluded.color_hex,
  price_bdt = 650,
  stock = 20,
  is_active = true;

with p2 as (
  insert into public.products (
    slug, name, short_tagline, category, description, image_url,
    base_price_bdt, compare_at_bdt, is_featured, is_active
  ) values (
    'mini-saddle-bag-fur-ball-charm',
    'Mini Saddle Crossbody Bag (with Fur Ball Charm)',
    '4 Colors • Free Fur Keychain • 10% Off on Any 2+ Bags',
    'Mini Saddle Bags',
    'Chic rounded mini saddle bag with contrast piping, magnetic button flap, and an adorable detachable fluffy fur-ball charm. Compact yet roomy enough for your smartphone, wallet, keys, and lip gloss.',
    '/images/bag_fb_khaki.jpg',
    650,
    850,
    true,
    true
  )
  on conflict (slug) do update set
    name = excluded.name,
    short_tagline = excluded.short_tagline,
    category = excluded.category,
    description = excluded.description,
    image_url = excluded.image_url,
    base_price_bdt = excluded.base_price_bdt,
    compare_at_bdt = excluded.compare_at_bdt,
    is_featured = true,
    is_active = true
  returning id
)
insert into public.product_variants (product_id, sku, label, color_hex, price_bdt, stock, is_active)
select id, v.sku, v.label, v.color_hex, 650, 20, true
from p2,
(values
  ('TB-BAG-FB-KHK', 'Khaki (with Fur Ball)', '#c8b698'),
  ('TB-BAG-FB-BRN', 'Brown (with Fur Ball)', '#5c3a21'),
  ('TB-BAG-FB-BLK', 'Black (with Fur Ball)', '#18181b'),
  ('TB-BAG-FB-WHT', 'White (with Fur Ball)', '#f5f5f4')
) as v(sku, label, color_hex)
on conflict (sku) do update set
  product_id = excluded.product_id,
  label = excluded.label,
  color_hex = excluded.color_hex,
  price_bdt = 650,
  stock = 20,
  is_active = true;

-- 4. Server-authoritative COD Order RPC (10% combo discount for 2+ items)
create or replace function public.create_cod_order(
  p_customer_name text,
  p_phone text,
  p_zone_id text,
  p_district text,
  p_street_address text,
  p_delivery_note text default null,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shipping_bdt integer;
  v_subtotal integer := 0;
  v_total_qty integer := 0;
  v_discount integer := 0;
  v_total integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_item jsonb;
  v_sku text;
  v_qty integer;
  v_var record;
begin
  if jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  select fee_bdt into v_shipping_bdt
  from public.shipping_zones
  where id = p_zone_id and is_active = true;

  if v_shipping_bdt is null then
    raise exception 'Invalid shipping zone: %', p_zone_id;
  end if;

  -- Validate and calculate subtotal
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_sku := v_item->>'sku';
    v_qty := greatest(1, coalesce((v_item->>'quantity')::integer, 1));

    select pv.id, pv.product_id, pv.sku, pv.label, pv.price_bdt, pv.stock, p.name as product_name
    into v_var
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    where pv.sku = v_sku and pv.is_active = true and p.is_active = true
    for update of pv;

    if not found then
      raise exception 'Product variant not found: %', v_sku;
    end if;

    if v_var.stock < v_qty then
      raise exception 'Insufficient stock for % (available: %)', v_sku, v_var.stock;
    end if;

    v_subtotal := v_subtotal + (v_var.price_bdt * v_qty);
    v_total_qty := v_total_qty + v_qty;
  end loop;

  -- Automatic 10% combo discount when buying 2 or more bags together
  if v_total_qty >= 2 then
    v_discount := round(v_subtotal * 0.10);
  end if;

  v_total := (v_subtotal - v_discount) + v_shipping_bdt;
  v_order_number := 'TB-' || to_char(now(), 'YYYYMM') || '-' || floor(1000 + random() * 9000)::text;

  insert into public.orders (
    order_number, customer_name, phone, shipping_zone_id, district,
    street_address, delivery_note, subtotal_bdt, discount_bdt,
    shipping_bdt, total_bdt, payment_method, payment_status, order_status
  ) values (
    v_order_number, p_customer_name, p_phone, p_zone_id, p_district,
    p_street_address, p_delivery_note, v_subtotal, v_discount,
    v_shipping_bdt, v_total, 'cod', 'pending', 'pending_confirmation'
  ) returning id into v_order_id;

  -- Insert order items & decrement stock
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_sku := v_item->>'sku';
    v_qty := greatest(1, coalesce((v_item->>'quantity')::integer, 1));

    select pv.id, pv.product_id, pv.sku, pv.label, pv.price_bdt, p.name as product_name
    into v_var
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    where pv.sku = v_sku;

    insert into public.order_items (
      order_id, product_id, variant_id, sku, product_name, variant_label, unit_price_bdt, quantity
    ) values (
      v_order_id, v_var.product_id, v_var.id, v_var.sku, v_var.product_name, v_var.label, v_var.price_bdt, v_qty
    );

    update public.product_variants
    set stock = stock - v_qty
    where id = v_var.id;

    insert into public.inventory_movements (variant_id, order_id, delta, reason)
    values (v_var.id, v_order_id, -v_qty, 'cod_order');
  end loop;

  return jsonb_build_object(
    'order_number', v_order_number,
    'subtotal_bdt', v_subtotal,
    'discount_bdt', v_discount,
    'shipping_bdt', v_shipping_bdt,
    'total_bdt', v_total
  );
end;
$$;

grant execute on function public.create_cod_order(text, text, text, text, text, text, jsonb) to anon, authenticated;
