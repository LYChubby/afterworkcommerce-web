import { CartContent } from "@/features/cart/components/cart-content";

export default function CartPage() {
  return (
    <main className="min-h-screen bg-[#F8F6F0] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="space-y-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#263D2D] sm:text-3xl">Keranjang Belanja</h1>

          <p className="text-sm text-[#6B7168] sm:text-base">Periksa pilihan produkmu sebelum melanjutkan ke checkout.</p>
        </header>

        <section aria-label="Konten keranjang belanja" className="rounded-2xl border border-[#E5E1D6] bg-white p-5 shadow-sm sm:p-8">
          <CartContent />
        </section>
      </div>
    </main>
  );
}
