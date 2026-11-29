import "client-only";

import type { ApiResponse } from "@/types/api";
import type { CreatePaymentResponse } from "@/types/payment";

export class PaymentServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentServiceError";
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(endpoint, {
      ...options,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options.headers,
      },
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new PaymentServiceError("Tidak dapat terhubung ke server. Periksa koneksi Anda.");
  }

  let result: ApiResponse<T>;

  try {
    result = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new PaymentServiceError("Server memberikan response yang tidak valid.");
  }

  if (!response.ok || !result.success) {
    throw new PaymentServiceError(result.message || "Terjadi kesalahan pada proses pembayaran.");
  }

  if (result.data === null) {
    throw new PaymentServiceError("Data pembayaran tidak ditemukan pada response server.");
  }

  return result.data;
}

export const PaymentService = {
  /**
   * Create payment for an existing order.
   *
   * Endpoint ini hanya membuat inisialisasi pembayaran
   * melalui backend. Proses pembayaran Snap dilakukan
   * pada tahap integrasi berikutnya.
   */
  createPayment(orderUuid: string): Promise<CreatePaymentResponse> {
    if (!orderUuid.trim()) {
      throw new PaymentServiceError("Order UUID tidak valid.");
    }

    return request<CreatePaymentResponse>(`/api/orders/${encodeURIComponent(orderUuid)}/payment`, {
      method: "POST",
    });
  },
};
