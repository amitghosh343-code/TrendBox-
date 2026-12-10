export type PaymentGatewayId = 'cod' | 'bkash' | 'sslcommerz';

export interface PaymentInitRequest {
  orderNumber: string;
  amountBdt: number;
  customerName: string;
  customerPhone: string;
}

export interface PaymentInitResult {
  gateway: PaymentGatewayId;
  status: 'cod_confirmed' | 'redirect_required' | 'not_configured';
  redirectUrl?: string;
  message: string;
}

export interface PaymentAdapter {
  id: PaymentGatewayId;
  label: string;
  isLive: boolean;
  initiate(req: PaymentInitRequest): Promise<PaymentInitResult>;
}
