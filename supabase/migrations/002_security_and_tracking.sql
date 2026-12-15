alter table public.orders
  add column if not exists idempotency_key text;

create unique index if not exists orders_idempotency_key_idx
  on public.orders (idempotency_key)
  where idempotency_key is not null;

alter table public.product_variants
  add column if not exists image_url text;

update public.product_variants set image_url = '/images/bag_pw_brown.jpg' where sku = 'TB-BAG-PW-BRN';
update public.product_variants set image_url = '/images/bag_pw_black.jpg' where sku = 'TB-BAG-PW-BLK';
update public.product_variants set image_url = '/images/bag_pw_white.jpg' where sku = 'TB-BAG-PW-WHT';
update public.product_variants set image_url = '/images/bag_pw_blue.jpg' where sku = 'TB-BAG-PW-BLU';
update public.product_variants set image_url = '/images/bag_fb_khaki.jpg' where sku = 'TB-BAG-FB-KHK';
update public.product_variants set image_url = '/images/bag_fb_khaki_alt.jpg' where sku = 'TB-BAG-FB-BRN';
update public.product_variants set image_url = '/images/bag_fb_khaki_alt.jpg' where sku = 'TB-BAG-FB-BLK';
update public.product_variants set image_url = '/images/bag_fb_khaki.jpg' where sku = 'TB-BAG-FB-WHT';

create or replace function public.create_cod_order(
  p_customer_name text,
  p_phone text,
  p_zone_id text,
  p_district text,
  p_street_address text,
  p_delivery_note text default null,
  p_items jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing record;
  v_shipping_bdt integer;
  v_subtotal integer := 0;
  v_total_qty integer := 0;
  v_discount integer := 0;
  v_total integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_clean_phone text;
  v_item jsonb;
  v_sku text;
  v_qty integer;
  v_var record;
begin
  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select order_number, subtotal_bdt, discount_bdt, shipping_bdt, total_bdt
    into v_existing
    from public.orders
    where idempotency_key = trim(p_idempotency_key);

    if found then
      return jsonb_build_object(
        'order_number', v_existing.order_number,
        'subtotal_bdt', v_existing.subtotal_bdt,
        'discount_bdt', v_existing.discount_bdt,
        'shipping_bdt', v_existing.shipping_bdt,
        'total_bdt', v_existing.total_bdt,
        'idempotent_replay', true
      );
    end if;
  end if;

  if length(trim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'Customer name is required';
  end if;

  v_clean_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]-]+', '', 'g');
  if v_clean_phone !~ '^([+]88)?01[3-9][0-9]{8}$' then
    raise exception 'Invalid Bangladesh mobile number';
  end if;

  if length(trim(coalesce(p_street_address, ''))) < 8 then
    raise exception 'Complete street address is required';
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Cart is empty or invalid';
  end if;

  if jsonb_array_length(p_items) > 10 then
    raise exception 'Too many distinct cart lines';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) e
    group by upper(trim(coalesce(e->>'sku', '')))
    having count(*) > 1
  ) then
    raise exception 'Duplicate SKU lines are not allowed; combine quantities';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where coalesce(e->>'sku', '') = ''
       or coalesce((e->>'quantity')::integer, 0) < 1
       or coalesce((e->>'quantity')::integer, 0) > 20
  ) then
    raise exception 'Invalid SKU or quantity (quantity must be 1-20)';
  end if;

  select fee_bdt into v_shipping_bdt
  from public.shipping_zones
  where id = p_zone_id and is_active = true;

  if v_shipping_bdt is null then
    raise exception 'Invalid shipping zone: %', p_zone_id;
  end if;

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

  if v_total_qty >= 2 then
    v_discount := round(v_subtotal * 0.10);
  end if;

  v_total := (v_subtotal - v_discount) + v_shipping_bdt;
  v_order_number := concat('TB-', to_char(now(), 'YYYYMM'), '-', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)));

  insert into public.orders (
    order_number, idempotency_key, customer_name, phone, shipping_zone_id, district,
    street_address, delivery_note, subtotal_bdt, discount_bdt,
    shipping_bdt, total_bdt, payment_method, payment_status, order_status
  ) values (
    v_order_number,
    nullif(trim(coalesce(p_idempotency_key, '')), ''),
    trim(p_customer_name),
    v_clean_phone,
    p_zone_id,
    trim(p_district),
    trim(p_street_address),
    nullif(trim(coalesce(p_delivery_note, '')), ''),
    v_subtotal,
    v_discount,
    v_shipping_bdt,
    v_total,
    'cod',
    'pending',
    'pending_confirmation'
  ) returning id into v_order_id;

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

grant execute on function public.create_cod_order(text, text, text, text, text, text, jsonb, text) to anon, authenticated;

create or replace function public.track_order(
  p_order_number text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_phone text;
  v_suffix text;
  v_order record;
  v_items jsonb;
begin
  v_clean_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]-]+', '', 'g');
  if length(v_clean_phone) < 8 then
    return null;
  end if;
  v_suffix := right(v_clean_phone, 8);

  select
    o.id,
    o.order_number,
    o.order_status,
    o.payment_method,
    o.payment_status,
    o.shipping_zone_id,
    o.district,
    o.subtotal_bdt,
    o.discount_bdt,
    o.shipping_bdt,
    o.total_bdt,
    o.created_at
  into v_order
  from public.orders o
  where upper(o.order_number) = upper(trim(coalesce(p_order_number, '')))
    and right(regexp_replace(o.phone, '[[:space:]-]+', '', 'g'), 8) = v_suffix;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_name', oi.product_name,
        'variant_label', oi.variant_label,
        'quantity', oi.quantity,
        'unit_price_bdt', oi.unit_price_bdt
      )
    ),
    '[]'::jsonb
  )
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  return jsonb_build_object(
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'shipping_zone_id', v_order.shipping_zone_id,
    'district', v_order.district,
    'subtotal_bdt', v_order.subtotal_bdt,
    'discount_bdt', v_order.discount_bdt,
    'shipping_bdt', v_order.shipping_bdt,
    'total_bdt', v_order.total_bdt,
    'created_at', v_order.created_at,
    'items', v_items
  );
end;
$$;

grant execute on function public.track_order(text, text) to anon, authenticated;
