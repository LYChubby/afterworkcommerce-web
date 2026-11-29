import { NextResponse } from "next/server";

import { ApiError, apiRequest } from "@/lib/api-client";
import { getAuthToken } from "@/lib/auth-session";
import type { CreatePaymentResponse } from "@/types/payment";

type RouteContext = {
  params: Promise<{
    orderUuid: string;
  }>;
};

export async function POST(_request: Request, { params }: RouteContext) {
  const { orderUuid } = await params;

  // Validate order UUID
  if (!orderUuid || !orderUuid.trim()) {
    return NextResponse.json(
      {
        success: false,
        message: "Order UUID tidak valid.",
        data: null,
        errors: null,
      },
      { status: 400 },
    );
  }

  // Authentication
  const token = await getAuthToken();

  if (!token) {
    return NextResponse.json(
      {
        success: false,
        message: "Unauthenticated.",
        data: null,
        errors: null,
      },
      { status: 401 },
    );
  }

  try {
    // Forward request to Laravel API
    const payment = await apiRequest<CreatePaymentResponse>(`orders/${encodeURIComponent(orderUuid)}/payment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Payment berhasil diinisialisasi.",
      data: payment,
      meta: null,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
          data: null,
          errors: error.errors,
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to process payment request.",
        data: null,
        errors: null,
      },
      { status: 502 },
    );
  }
}
