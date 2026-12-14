export interface AdminOrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  shipping_zone_id: string;
  district: string;
  street_address: string;
  subtotal_bdt: number;
  discount_bdt?: number;
  shipping_bdt: number;
  total_bdt: number;
  order_status: string;
  created_at?: string;
}

export interface AdminDashboardStats {
  totalOrders: number;
  totalRevenueBdt: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
}

export function computeAdminStats(orders: AdminOrderRow[]): AdminDashboardStats {
  let totalRevenueBdt = 0;
  let pendingOrders = 0;
  let deliveredOrders = 0;
  let cancelledOrders = 0;

  for (const o of orders) {
    const status = String(o.order_status || '');
    if (status === 'cancelled') {
      cancelledOrders += 1;
    } else {
      totalRevenueBdt += Math.max(0, Math.round(Number(o.total_bdt) || 0));
    }
    if (status === 'pending_confirmation' || status === 'confirmed' || status === 'packed' || status === 'in_transit') {
      pendingOrders += 1;
    }
    if (status === 'delivered') {
      deliveredOrders += 1;
    }
  }

  return {
    totalOrders: orders.length,
    totalRevenueBdt,
    pendingOrders,
    deliveredOrders,
    cancelledOrders,
  };
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @)
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOrdersCsv(orders: AdminOrderRow[]): string {
  const headers = [
    'Order Number',
    'Date',
    'Customer Name',
    'Phone',
    'District',
    'Address',
    'Zone',
    'Subtotal (BDT)',
    'Discount (BDT)',
    'Shipping (BDT)',
    'Total COD (BDT)',
    'Status',
  ];

  const rows = orders.map((o) =>
    [
      o.order_number,
      o.created_at || '',
      o.customer_name,
      o.phone,
      o.district,
      o.street_address,
      o.shipping_zone_id,
      o.subtotal_bdt,
      o.discount_bdt || 0,
      o.shipping_bdt,
      o.total_bdt,
      o.order_status,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
