import type { PaymentAdapter, PaymentInitRequest, PaymentInitResult } from './types';

// Calls Supabase Edge Function so BKASH_APP_KEY / APP_SECRET never touch frontend
export const bkashAdapter: PaymentAdapter = {
  id: 'bkash',
  label: 'bKash Tokenized Checkout',
  isLive: false,
  async initiate(req: PaymentInitRequest): Promise<PaymentInitResult> {
    return {
      gateway: 'bkash',
      status: 'not_configured',
      message: `bKash adapter ready for order ${req.orderNumber}. Connect Edge Function to activate.`,
    };
  },
};
