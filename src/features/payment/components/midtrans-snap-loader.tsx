"use client";

import { useEffect } from "react";
import Script from "next/script";

interface MidtransSnapLoaderProps {
  onReady?: () => void;
  onError?: (error: Error) => void;
}

export function MidtransSnapLoader({ onReady, onError }: MidtransSnapLoaderProps) {
  const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY?.trim();

  const isProduction = process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true";

  useEffect(() => {
    if (!clientKey) {
      onError?.(new Error("Midtrans Client Key belum dikonfigurasi."));
    }
  }, [clientKey, onError]);

  if (!clientKey) {
    return null;
  }

  const scriptUrl = isProduction ? "https://app.midtrans.com/snap/snap.js" : "https://app.sandbox.midtrans.com/snap/snap.js";

  return (
    <Script
      id="midtrans-snap-script"
      src={scriptUrl}
      strategy="afterInteractive"
      data-client-key={clientKey}
      onReady={onReady}
      onError={() => {
        onError?.(new Error("Gagal memuat Midtrans Snap JS."));
      }}
    />
  );
}
