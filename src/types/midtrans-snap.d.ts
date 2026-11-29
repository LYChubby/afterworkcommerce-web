export {};

declare global {
  interface MidtransTransactionResult {
    status_code?: string;
    status_message?: string;
    transaction_status?: string;
    order_id?: string;
    transaction_id?: string;
    payment_type?: string;
    fraud_status?: string;
  }

  interface MidtransSnapOptions {
    onSuccess?: (result: MidtransTransactionResult) => void;
    onPending?: (result: MidtransTransactionResult) => void;
    onError?: (result: MidtransTransactionResult) => void;
    onClose?: () => void;
    language?: "id" | "en";
  }

  interface MidtransSnap {
    pay: (snapToken: string, options?: MidtransSnapOptions) => void;
    show?: () => void;
    hide?: () => void;
  }

  interface Window {
    snap?: MidtransSnap;
  }
}
