import type { PaymentAdapter, PaymentInitRequest, PaymentInitResult } from './types';

// Calls Supabase Edge Function so SSLCOMMERZ_STORE_ID & STORE_PASS never touch frontend
export const sslcommerzAdapter: PaymentAdapter = {
  id: 'sslcommerz',
  label: 'SSLCommerz (Cards / MFS)',
  isLive: false,
  async initiate(req: PaymentInitRequest): Promise<PaymentInitResult> {
    // Future: await supabase.functions.invoke('payment-init', { body: { gateway: 'sslcommerz', ...req } })
    return {
      gateway: 'sslcommerz',
      status: 'not_configured',
      message: `SSLCommerz adapter ready for order ${req.orderNumber}. Connect Edge Function to activate.`,
    };
  },
};
