export type DeliveryZoneId = 'inside_dhaka' | 'dhaka_sub' | 'outside_dhaka';

export type DbOrderStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'packed'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export interface DeliveryZoneInfo {
  id: DeliveryZoneId;
  label: string;
  eta: string;
  feeBdt: number;
}

export const DELIVERY_ZONES: Record<DeliveryZoneId, DeliveryZoneInfo> = {
  inside_dhaka: {
    id: 'inside_dhaka',
    label: 'Inside Dhaka City',
    eta: '24–48 Hours',
    feeBdt: 70,
  },
  dhaka_sub: {
    id: 'dhaka_sub',
    label: 'Dhaka Sub-Area',
    eta: '24–72 Hours',
    feeBdt: 100,
  },
  outside_dhaka: {
    id: 'outside_dhaka',
    label: 'Outside Dhaka (All 64 Districts)',
    eta: '48–72 Hours',
    feeBdt: 130,
  },
};

export interface PriceLineItem {
  priceBdt: number;
  quantity: number;
  maxStock?: number;
}

export interface OrderPricingSummary {
  itemCount: number;
  subtotalBdt: number;
  hasComboDiscount: boolean;
  discountBdt: number;
  shippingBdt: number;
  totalBdt: number;
}

export function formatBDT(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-US')}`;
}

export function normalizeBdPhone(phone: string): string {
  const cleaned = phone.replace(/[\s-]/g, '').trim();
  if (cleaned.startsWith('+880')) {
    return cleaned.slice(3);
  }
  if (cleaned.startsWith('880') && cleaned.length === 13) {
    return cleaned.slice(2);
  }
  return cleaned;
}

export function validateBdPhone(phone: string): boolean {
  const normalized = normalizeBdPhone(phone);
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function calculateOrderPricing(
  items: PriceLineItem[],
  zoneId: DeliveryZoneId
): OrderPricingSummary {
  let itemCount = 0;
  let subtotalBdt = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    const unitPrice = Math.max(0, Math.round(Number(item.priceBdt) || 0));
    itemCount += qty;
    subtotalBdt += unitPrice * qty;
  }

  const hasComboDiscount = itemCount >= 2;
  const discountBdt = hasComboDiscount ? Math.round(subtotalBdt * 0.1) : 0;
  const zone = DELIVERY_ZONES[zoneId];
  const shippingBdt = itemCount > 0 && zone ? zone.feeBdt : 0;
  const totalBdt = Math.max(0, subtotalBdt - discountBdt) + shippingBdt;

  return {
    itemCount,
    subtotalBdt,
    hasComboDiscount,
    discountBdt,
    shippingBdt,
    totalBdt,
  };
}

export const ORDER_STATUS_LABELS: Record<DbOrderStatus, string> = {
  pending_confirmation: 'Pending Confirmation',
  confirmed: 'Confirmed',
  packed: 'Packed',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function mapDbStatusToLabel(status: string): string {
  return ORDER_STATUS_LABELS[status as DbOrderStatus] || status;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
