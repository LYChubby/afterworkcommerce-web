import { Suspense } from "react";
import { LoaderCircle } from "lucide-react";

import CheckoutContent from "@/features/checkout/components/checkout-content";

export default function CheckoutPage() {
  return (
    <main className="min-h-screen bg-[#F8F6F0] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="space-y-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#263D2D] sm:text-3xl">Checkout</h1>

          <p className="text-sm text-[#6B7168] sm:text-base">Periksa pesanan, alamat pengiriman, dan pilihan pengiriman sebelum membuat pesanan.</p>
        </header>

        <section aria-label="Konten checkout" className="rounded-2xl border border-[#E5E1D6] bg-white p-5 shadow-sm sm:p-8">
          <Suspense
            fallback={
              <div className="flex min-h-[240px] items-center justify-center">
                <LoaderCircle className="size-8 animate-spin text-[#55745B]" />
              </div>
            }
          >
            <CheckoutContent />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
