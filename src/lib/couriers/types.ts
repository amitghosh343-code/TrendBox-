export type CourierProviderId = 'steadfast' | 'pathao' | 'redx';

export interface CourierParcelPayload {
  orderNumber: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  district: string;
  codAmountBdt: number;
  note?: string;
}

export interface CourierDispatchResult {
  provider: CourierProviderId;
  status: 'dispatched' | 'not_configured';
  consignmentId?: string;
  trackingCode?: string;
  message: string;
}

export interface CourierAdapter {
  id: CourierProviderId;
  label: string;
  isLive: boolean;
  createParcel(payload: CourierParcelPayload): Promise<CourierDispatchResult>;
}
