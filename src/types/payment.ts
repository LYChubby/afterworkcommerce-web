export type PaymentStatus = "pending" | "paid" | "failed" | "expired" | "cancelled";

export interface Payment {
  uuid: string;
  provider: string;
  provider_order_id: string;
  gross_amount: number;
  currency: string;
  status: PaymentStatus;
  snap_token: string | null;
  redirect_url: string | null;
  paid_at: string | null;
  expired_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreatePaymentResponse {
  payment_uuid: string;
  provider_order_id: string;
  gross_amount: number;
  status: string;
  snap_token: string | null;
  redirect_url: string | null;
}
