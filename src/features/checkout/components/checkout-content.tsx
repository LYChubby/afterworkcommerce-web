"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, LoaderCircle, MapPin, Plus, ShoppingBag, Truck } from "lucide-react";

import { CartService, CartServiceError } from "@/features/cart/services/cart-service";
import { getAddresses } from "@/features/addresses/services/address-service";
import { getProduct, ProductServiceError } from "@/features/products/services/product-service";
import { ShippingService, ShippingServiceError } from "@/features/shipping/services/shipping-service";
import { MidtransSnapLoader } from "@/features/payment/components/midtrans-snap-loader";
import { PaymentService, PaymentServiceError } from "@/features/payment/services/payment-service";
import { CheckoutService, CheckoutServiceError } from "@/features/checkout/services/checkout-service";

import type { CreatePaymentResponse } from "@/types/payment";
import type { CheckoutPayload, Order } from "@/types/order";
import type { Address } from "@/types/address";
import type { CartItem } from "@/types/cart";
import type { Product, ProductVariant } from "@/types/product";
import type { ShippingRateOption, ShippingRateResponse } from "@/types/shipping";

type CheckoutPreviewItem = {
  key: string;
  variantUuid: string;
  name: string;
  slug: string | null;
  image: string | null;
  variantName: string;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  discount: number;
  total: number;
};

type CheckoutPreview = {
  source: "direct" | "cart";
  items: CheckoutPreviewItem[];
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function getProductImage(product: Product) {
  return product.images.find((image) => image.is_primary)?.url ?? product.images[0]?.url ?? null;
}

function getVariantName(variant: ProductVariant) {
  const parts = [variant.color.name, variant.size.name].filter((value): value is string => Boolean(value));

  return parts.length > 0 ? parts.join(" / ") : "Varian produk";
}

function createCartPreviewItem(item: CartItem): CheckoutPreviewItem {
  return {
    key: item.variant.uuid ?? item.variant.sku ?? item.product.name ?? "cart-item",
    variantUuid: item.variant.uuid ?? "",
    name: item.product.name ?? "Produk",
    slug: item.product.slug,
    image: item.product.image?.url ?? null,
    variantName: [item.variant.color.name, item.variant.size.name].filter((value): value is string => Boolean(value)).join(" / ") || "Varian produk",
    sku: item.variant.sku,
    quantity: item.quantity,
    unitPrice: item.effective_unit_price,
    subtotal: item.line_subtotal,
    discount: item.line_discount,
    total: item.line_total,
  };
}

function createDirectPreviewItem(product: Product, variant: ProductVariant, quantity: number): CheckoutPreviewItem {
  const originalPrice = Number(product.price);
  const effectivePrice = Number(product.effective_price);

  const subtotal = originalPrice * quantity;
  const total = effectivePrice * quantity;

  return {
    key: variant.uuid,
    variantUuid: variant.uuid,
    name: product.name,
    slug: product.slug,
    image: getProductImage(product),
    variantName: getVariantName(variant),
    sku: variant.sku,
    quantity,
    unitPrice: effectivePrice,
    subtotal,
    discount: Math.max(subtotal - total, 0),
    total,
  };
}

function getFullAddress(address: Address) {
  return [address.address_line, address.subdistrict, address.district, address.city, address.province, address.postal_code, address.country].filter(Boolean).join(", ");
}

export default function CheckoutContent() {
  const searchParams = useSearchParams();

  const source = searchParams.get("source");
  const variantsParam = searchParams.get("variants");
  const slug = searchParams.get("slug");
  const variantUuid = searchParams.get("variant_uuid");
  const quantityParam = searchParams.get("quantity");

  // Checkout preview state
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Address state
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressUuid, setSelectedAddressUuid] = useState<string | null>(null);
  const [isAddressLoading, setIsAddressLoading] = useState(true);
  const [addressError, setAddressError] = useState<string | null>(null);

  // Shipping state
  const [shippingRates, setShippingRates] = useState<ShippingRateOption[]>([]);
  const [selectedShippingQuoteUuid, setSelectedShippingQuoteUuid] = useState<string | null>(null);
  const [isShippingLoading, setIsShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);

  // Order creation state
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  // Payment initialization state
  const [payment, setPayment] = useState<CreatePaymentResponse | null>(null);
  const [isPaymentLoading, setIsPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Midtrans Snap state
  const [isSnapReady, setIsSnapReady] = useState(false);
  const [snapError, setSnapError] = useState<string | null>(null);
  const [snapMessage, setSnapMessage] = useState<string | null>(null);

  // Load checkout items
  useEffect(() => {
    let isMounted = true;

    async function loadCheckoutItems() {
      setIsLoading(true);
      setErrorMessage(null);
      setPreview(null);

      try {
        if (source !== "direct" && source !== "cart") {
          throw new Error("Sumber checkout tidak valid.");
        }

        // Direct Buy
        if (source === "direct") {
          if (!slug || !variantUuid || !quantityParam) {
            throw new Error("Data Direct Buy tidak lengkap.");
          }

          const quantity = Number(quantityParam);

          if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Quantity produk tidak valid.");
          }

          const product = await getProduct(slug);

          if (!isMounted) return;

          if (!product.is_active) {
            throw new Error("Produk ini sudah tidak tersedia.");
          }

          const variant = product.variants.find((item) => item.uuid === variantUuid);

          if (!variant) {
            throw new Error("Varian produk tidak ditemukan.");
          }

          if (!variant.is_available || variant.available_stock < quantity) {
            throw new Error("Stok varian tidak mencukupi.");
          }

          const item = createDirectPreviewItem(product, variant, quantity);

          setPreview({
            source: "direct",
            items: [item],
          });

          return;
        }

        // Checkout dari Cart
        if (!variantsParam) {
          throw new Error("Produk yang dipilih untuk checkout tidak ditemukan.");
        }

        const selectedUuids = variantsParam
          .split(",")
          .map((uuid) => uuid.trim())
          .filter(Boolean);

        if (selectedUuids.length === 0) {
          throw new Error("Pilih minimal satu produk untuk checkout.");
        }

        if (new Set(selectedUuids).size !== selectedUuids.length) {
          throw new Error("Terdapat varian duplikat pada checkout.");
        }

        const cart = await CartService.getCart();

        if (!isMounted) return;

        const selectedItems = cart.items.filter((item) => item.variant.uuid !== null && selectedUuids.includes(item.variant.uuid));

        if (selectedItems.length !== selectedUuids.length) {
          throw new Error("Sebagian produk pilihan tidak ditemukan di keranjang. Silakan kembali ke Cart.");
        }

        const items = selectedItems.map(createCartPreviewItem);

        setPreview({
          source: "cart",
          items,
        });
      } catch (error) {
        if (!isMounted) return;

        setErrorMessage(error instanceof CartServiceError || error instanceof ProductServiceError ? error.message : error instanceof Error ? error.message : "Terjadi kesalahan saat memuat checkout.");
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadCheckoutItems();

    return () => {
      isMounted = false;
    };
  }, [source, variantsParam, slug, variantUuid, quantityParam]);

  // Load saved addresses
  useEffect(() => {
    let isMounted = true;

    async function loadAddresses() {
      setIsAddressLoading(true);
      setAddressError(null);

      try {
        const result = await getAddresses();

        if (!isMounted) return;

        setAddresses(result);

        const defaultAddress = result.find((address) => address.is_default);
        const initialAddress = defaultAddress ?? result[0] ?? null;

        setSelectedAddressUuid(initialAddress?.uuid ?? null);
      } catch (error) {
        if (!isMounted) return;

        setAddressError(error instanceof Error ? error.message : "Gagal memuat alamat pengiriman.");
      } finally {
        if (isMounted) {
          setIsAddressLoading(false);
        }
      }
    }

    void loadAddresses();

    return () => {
      isMounted = false;
    };
  }, []);

  // Selected address
  const selectedAddress = addresses.find((address) => address.uuid === selectedAddressUuid) ?? null;

  // Load shipping rates when checkout items and address are ready
  useEffect(() => {
    let isMounted = true;

    async function loadShippingRates() {
      // Reset rates whenever the address or checkout items change.
      setShippingRates([]);
      setSelectedShippingQuoteUuid(null);
      setShippingError(null);

      if (!preview || !selectedAddress || preview.items.length === 0) {
        setIsShippingLoading(false);
        return;
      }

      const shippingItems = preview.items.map((item) => ({
        variant_uuid: item.variantUuid,
        quantity: item.quantity,
      }));

      if (shippingItems.some((item) => !item.variant_uuid)) {
        setShippingError("UUID varian produk tidak valid.");
        setIsShippingLoading(false);
        return;
      }

      setIsShippingLoading(true);

      try {
        const result: ShippingRateResponse = await ShippingService.getRates({
          postal_code: selectedAddress.postal_code,
          items: shippingItems,
        });

        if (!isMounted) return;

        setShippingRates(result.options);

        if (result.options.length === 0) {
          setShippingError("Tidak ada layanan pengiriman yang tersedia untuk alamat ini.");
        }
      } catch (error) {
        if (!isMounted) return;

        setShippingError(error instanceof ShippingServiceError ? error.message : error instanceof Error ? error.message : "Gagal mengambil tarif pengiriman.");
      } finally {
        if (isMounted) {
          setIsShippingLoading(false);
        }
      }
    }

    void loadShippingRates();

    return () => {
      isMounted = false;
    };
  }, [preview, selectedAddress]);

  // Selected shipping rate
  const selectedShipping = shippingRates.find((rate) => rate.quote_uuid === selectedShippingQuoteUuid) ?? null;

  // Product summary
  const subtotal = preview?.items.reduce((total, item) => total + item.subtotal, 0) ?? 0;

  const discountTotal = preview?.items.reduce((total, item) => total + item.discount, 0) ?? 0;

  const productTotal = preview?.items.reduce((total, item) => total + item.total, 0) ?? 0;

  // Shipping summary
  const shippingFee = selectedShipping?.shipping_fee ?? 0;

  // Checkout total (product + shipping)
  const checkoutTotal = productTotal + shippingFee;

  // Create order and initialize payment
  async function handleCreateOrder() {
    if (isSubmittingOrder || isPaymentLoading || payment) return;

    setOrderError(null);
    setPaymentError(null);

    let order = createdOrder;

    // Create order only if it hasn't been created yet.
    // This prevents duplicate orders when payment initialization fails.
    if (!order) {
      if (!selectedAddress) {
        setOrderError("Silakan pilih alamat pengiriman terlebih dahulu.");
        return;
      }

      if (!selectedShipping) {
        setOrderError("Silakan pilih layanan pengiriman terlebih dahulu.");
        return;
      }

      if (!preview || preview.items.length === 0) {
        setOrderError("Tidak ada produk yang dapat diproses.");
        return;
      }

      const payload: CheckoutPayload =
        preview.source === "direct"
          ? {
              source: "direct",
              items: preview.items.map((item) => ({
                variant_uuid: item.variantUuid,
                quantity: item.quantity,
              })),
              address_uuid: selectedAddress.uuid,
              shipping_quote_uuid: selectedShipping.quote_uuid,
            }
          : {
              source: "cart",
              items: preview.items.map((item) => ({
                variant_uuid: item.variantUuid,
              })),
              address_uuid: selectedAddress.uuid,
              shipping_quote_uuid: selectedShipping.quote_uuid,
            };

      setIsSubmittingOrder(true);

      try {
        order = await CheckoutService.createOrder(payload);
        setCreatedOrder(order);
      } catch (error) {
        setOrderError(error instanceof CheckoutServiceError ? error.message : error instanceof Error ? error.message : "Gagal membuat pesanan. Silakan coba kembali.");
        setIsSubmittingOrder(false);
        return;
      } finally {
        setIsSubmittingOrder(false);
      }
    }

    // Initialize payment for the existing order
    if (!order) {
      setOrderError("Data order tidak ditemukan.");
      return;
    }

    setIsPaymentLoading(true);

    try {
      const paymentResponse = await PaymentService.createPayment(order.uuid);

      setPayment(paymentResponse);
    } catch (error) {
      setPaymentError(error instanceof PaymentServiceError ? error.message : error instanceof Error ? error.message : "Gagal menginisialisasi pembayaran.");
    } finally {
      setIsPaymentLoading(false);
    }
  }

  // Midtrans Snap callbacks
  const handleSnapReady = useCallback(() => {
    setIsSnapReady(true);
    setSnapError(null);
  }, []);

  const handleSnapLoadError = useCallback((error: Error) => {
    setIsSnapReady(false);
    setSnapError(error.message);
  }, []);

  const handleOpenSnap = useCallback(() => {
    if (!payment?.snap_token) {
      setSnapError("Snap Token pembayaran tidak tersedia.");
      return;
    }

    if (!window.snap) {
      setSnapError("Midtrans Snap belum siap. Silakan coba kembali.");
      return;
    }

    setSnapError(null);
    setSnapMessage(null);

    try {
      window.snap.pay(payment.snap_token, {
        language: "id",

        onSuccess: () => {
          setSnapMessage("Pembayaran berhasil dikirim. Kami sedang memverifikasi status pembayaran Anda.");
        },

        onPending: () => {
          setSnapMessage("Pembayaran belum selesai. Silakan ikuti instruksi pembayaran yang ditampilkan.");
        },

        onError: () => {
          setSnapMessage("Terjadi kendala saat memproses pembayaran. Silakan periksa kembali instruksi pembayaran.");
        },

        onClose: () => {
          setSnapMessage("Jendela pembayaran ditutup. Anda masih dapat melanjutkan pembayaran melalui tombol Bayar Sekarang.");
        },
      });
    } catch {
      setSnapError("Gagal membuka jendela pembayaran Midtrans.");
    }
  }, [payment]);

  return (
    <main className="min-h-screen bg-[#F8F5EF] pb-12">
      {createdOrder && payment && <MidtransSnapLoader onReady={handleSnapReady} onError={handleSnapLoadError} />}
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <Link href={source === "cart" ? "/cart" : slug ? `/products/${slug}` : "/"} className="mb-5 inline-flex items-center gap-2 text-sm text-[#66715E] transition hover:text-[#344735]">
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Link>

          <div>
            <p className="text-sm font-medium tracking-[0.18em] text-[#A58A56]">AFTERWORK COMMERCE</p>
            <h1 className="mt-2 text-3xl font-semibold text-[#344735] sm:text-4xl">Checkout</h1>
            <p className="mt-2 text-sm text-[#77766F]">Periksa pesanan, alamat, dan pengiriman sebelum melanjutkan.</p>
          </div>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="flex min-h-[300px] flex-col items-center justify-center gap-4 rounded-2xl border border-[#E8E1D5] bg-white">
            <LoaderCircle className="h-8 w-8 animate-spin text-[#66715E]" />
            <p className="text-sm text-[#77766F]">Memuat detail checkout...</p>
          </div>
        )}

        {/* Checkout error */}
        {!isLoading && errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-white p-6">
            <div className="text-sm font-medium text-red-700">Checkout tidak dapat dilanjutkan</div>
            <p className="mt-2 text-sm text-red-600">{errorMessage}</p>

            <Link href={source === "cart" ? "/cart" : "/"} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#344735] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#263627]">
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Link>
          </div>
        )}

        {/* Order and Payment Status */}
        {!isLoading && !errorMessage && createdOrder && (
          <div className="mx-auto max-w-xl rounded-2xl border border-[#D8DCCF] bg-white p-6 text-center sm:p-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E8EFE3]">
              <Check className="h-8 w-8 text-[#53634D]" />
            </div>

            <p className="mt-5 text-sm font-medium tracking-wider text-[#A58A56]">ORDER BERHASIL DIBUAT</p>

            <h2 className="mt-2 text-2xl font-semibold text-[#344735]">Pesanan Anda berhasil dibuat</h2>

            <p className="mt-3 text-sm leading-relaxed text-[#77766F]">Pesanan sudah tercatat. Kami sedang menyiapkan informasi pembayaran untuk pesanan Anda.</p>

            {/* Order Information */}
            <div className="mt-6 rounded-xl bg-[#F8F5EF] p-5 text-left">
              <div>
                <p className="text-xs text-[#77766F]">Nomor Order</p>
                <p className="mt-1 font-semibold text-[#344735]">{createdOrder.order_number}</p>
              </div>

              <div className="mt-4 border-t border-[#E8E1D5] pt-4">
                <p className="text-xs text-[#77766F]">Total Pesanan</p>
                <p className="mt-1 text-xl font-semibold text-[#344735]">{formatCurrency(Number(createdOrder.grand_total))}</p>
              </div>

              {createdOrder.payment_deadline_at && (
                <div className="mt-4 border-t border-[#E8E1D5] pt-4">
                  <p className="text-xs text-[#77766F]">Batas Pembayaran</p>

                  <p className="mt-1 text-sm font-medium text-[#344735]">
                    {new Date(createdOrder.payment_deadline_at).toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
              )}

              <div className="mt-4 border-t border-[#E8E1D5] pt-4">
                <p className="text-xs text-[#77766F]">Status Order</p>

                <p className="mt-1 inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">{createdOrder.status}</p>
              </div>

              {/* Payment Information */}
              {payment && (
                <div className="mt-4 border-t border-[#E8E1D5] pt-4">
                  <p className="text-xs text-[#77766F]">Status Inisialisasi Pembayaran</p>

                  <p className="mt-1 inline-flex rounded-full bg-[#E8EFE3] px-3 py-1 text-xs font-medium text-[#53634D]">{payment.status}</p>

                  <div className="mt-3">
                    <p className="text-xs text-[#77766F]">Provider Order ID</p>

                    <p className="mt-1 break-all text-sm font-medium text-[#344735]">{payment.provider_order_id}</p>
                  </div>

                  <div className="mt-3">
                    <p className="text-xs text-[#77766F]">Nominal Pembayaran</p>

                    <p className="mt-1 text-sm font-semibold text-[#344735]">{formatCurrency(payment.gross_amount)}</p>
                  </div>

                  {snapError && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
                      <p className="text-sm text-red-700">{snapError}</p>
                    </div>
                  )}

                  {snapMessage && (
                    <div className="mt-4 rounded-xl border border-[#D8DCCF] bg-[#F4F6F0] p-3">
                      <p className="text-sm leading-relaxed text-[#53634D]">{snapMessage}</p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleOpenSnap}
                    disabled={!isSnapReady || !payment.snap_token}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#344735] px-5 py-3.5 text-sm font-medium text-white transition hover:bg-[#263627] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {!isSnapReady ? (
                      <>
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                        Memuat Pembayaran...
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-4 w-4" />
                        Bayar Sekarang
                      </>
                    )}
                  </button>

                  <p className="mt-3 text-center text-xs leading-relaxed text-[#99978F]">Pembayaran diproses secara aman melalui Midtrans.</p>
                </div>
              )}
            </div>

            {/* Payment Error */}
            {paymentError && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left">
                <p className="text-sm font-medium text-amber-800">Pembayaran belum berhasil diinisialisasi</p>

                <p className="mt-1 text-sm text-amber-700">{paymentError}</p>

                <button
                  type="button"
                  onClick={handleCreateOrder}
                  disabled={isPaymentLoading || isSubmittingOrder}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#344735] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#263627] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPaymentLoading ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Menginisialisasi Pembayaran...
                    </>
                  ) : (
                    "Coba Inisialisasi Pembayaran Lagi"
                  )}
                </button>
              </div>
            )}

            {/* Payment Loading */}
            {isPaymentLoading && (
              <div className="mt-5 flex items-center justify-center gap-3 rounded-xl bg-[#F4F6F0] p-4">
                <LoaderCircle className="h-5 w-5 animate-spin text-[#66715E]" />

                <p className="text-sm text-[#53634D]">Menginisialisasi pembayaran...</p>
              </div>
            )}

            <Link href="/" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#344735] px-5 py-3.5 text-sm font-medium text-white transition hover:bg-[#263627]">
              Kembali ke Beranda
            </Link>
          </div>
        )}

        {/* Checkout content */}
        {!isLoading && !errorMessage && preview && !createdOrder && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
            {/* Main content */}
            <div className="space-y-6">
              {/* Address section */}
              <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-5 w-5 text-[#66715E]" />
                      <h2 className="text-lg font-semibold text-[#344735]">Alamat Pengiriman</h2>
                    </div>

                    <p className="mt-2 text-sm text-[#77766F]">Pilih alamat tujuan pesanan Anda.</p>
                  </div>

                  <Link href="/addresses" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D8DCCF] px-3 py-2 text-xs font-medium text-[#53634D] transition hover:bg-[#F4F6F0] sm:text-sm">
                    <Plus className="h-4 w-4" />
                    Kelola
                  </Link>
                </div>

                {isAddressLoading && (
                  <div className="mt-6 flex items-center gap-3 text-sm text-[#77766F]">
                    <LoaderCircle className="h-5 w-5 animate-spin text-[#66715E]" />
                    Memuat alamat...
                  </div>
                )}

                {!isAddressLoading && addressError && (
                  <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="text-sm text-red-700">{addressError}</p>
                  </div>
                )}

                {!isAddressLoading && !addressError && addresses.length === 0 && (
                  <div className="mt-5 rounded-xl border border-dashed border-[#D8DCCF] bg-[#F8F8F4] p-5 text-center">
                    <MapPin className="mx-auto h-8 w-8 text-[#8A947F]" />

                    <p className="mt-3 text-sm font-medium text-[#344735]">Belum ada alamat pengiriman</p>

                    <p className="mt-1 text-xs text-[#77766F]">Tambahkan alamat terlebih dahulu untuk melanjutkan checkout.</p>

                    <Link href="/addresses" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#344735] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#263627]">
                      <Plus className="h-4 w-4" />
                      Tambah Alamat
                    </Link>
                  </div>
                )}

                {!isAddressLoading && !addressError && addresses.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {addresses.map((address) => {
                      const isSelected = address.uuid === selectedAddressUuid;

                      return (
                        <button
                          key={address.uuid}
                          type="button"
                          onClick={() => setSelectedAddressUuid(address.uuid)}
                          className={`w-full rounded-xl border p-4 text-left transition ${isSelected ? "border-[#66715E] bg-[#F4F6F0]" : "border-[#E8E1D5] bg-white hover:border-[#B9C1AF]"}`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${isSelected ? "border-[#66715E] bg-[#66715E]" : "border-[#C8C8C0] bg-white"}`}>
                              {isSelected && <Check className="h-3.5 w-3.5 text-white" />}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-medium text-[#344735]">{address.recipient_name}</p>

                                {address.label && <span className="rounded-md bg-[#ECE9DF] px-2 py-0.5 text-xs text-[#77766F]">{address.label}</span>}

                                {address.is_default && <span className="rounded-md bg-[#E8EFE3] px-2 py-0.5 text-xs text-[#53634D]">Utama</span>}
                              </div>

                              <p className="mt-1 text-sm text-[#77766F]">{address.phone}</p>

                              <p className="mt-2 text-sm leading-relaxed text-[#55564F]">{getFullAddress(address)}</p>

                              {address.notes && <p className="mt-2 text-xs text-[#88877F]">Catatan: {address.notes}</p>}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Shipping section */}
              <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <Truck className="mt-0.5 h-5 w-5 text-[#66715E]" />

                  <div>
                    <h2 className="text-lg font-semibold text-[#344735]">Pilihan Pengiriman</h2>

                    <p className="mt-1 text-sm text-[#77766F]">Pilih layanan pengiriman yang tersedia untuk alamat Anda.</p>
                  </div>
                </div>

                {!selectedAddress && !isAddressLoading && <div className="mt-5 rounded-xl bg-[#F8F8F4] p-4 text-sm text-[#77766F]">Pilih atau tambahkan alamat pengiriman untuk melihat tarif pengiriman.</div>}

                {isShippingLoading && (
                  <div className="mt-5 flex items-center gap-3 rounded-xl bg-[#F8F8F4] p-4">
                    <LoaderCircle className="h-5 w-5 animate-spin text-[#66715E]" />

                    <div>
                      <p className="text-sm font-medium text-[#344735]">Mencari layanan pengiriman</p>
                      <p className="mt-1 text-xs text-[#77766F]">Mohon tunggu, kami sedang memeriksa tarif.</p>
                    </div>
                  </div>
                )}

                {!isShippingLoading && shippingError && (
                  <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-medium text-amber-800">Layanan pengiriman belum tersedia</p>

                    <p className="mt-1 text-sm text-amber-700">{shippingError}</p>
                  </div>
                )}

                {!isShippingLoading && !shippingError && shippingRates.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {shippingRates.map((rate) => {
                      const isSelected = rate.quote_uuid === selectedShippingQuoteUuid;

                      const serviceName = rate.courier_service_name ?? rate.courier_service_code ?? "Layanan pengiriman";

                      return (
                        <button
                          key={rate.quote_uuid}
                          type="button"
                          onClick={() => setSelectedShippingQuoteUuid(rate.quote_uuid)}
                          className={`w-full rounded-xl border p-4 text-left transition ${isSelected ? "border-[#66715E] bg-[#F4F6F0]" : "border-[#E8E1D5] bg-white hover:border-[#B9C1AF]"}`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${isSelected ? "border-[#66715E] bg-[#66715E]" : "border-[#C8C8C0] bg-white"}`}>
                              {isSelected && <Check className="h-3.5 w-3.5 text-white" />}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="font-medium text-[#344735]">{rate.courier_name}</p>

                                  <p className="mt-1 text-sm text-[#77766F]">{serviceName}</p>
                                </div>

                                <p className="shrink-0 text-sm font-semibold text-[#344735]">{formatCurrency(rate.shipping_fee)}</p>
                              </div>

                              {rate.description && <p className="mt-2 text-xs text-[#77766F]">{rate.description}</p>}

                              {rate.duration && <p className="mt-2 text-xs text-[#66715E]">Estimasi: {rate.duration}</p>}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isShippingLoading && !shippingError && shippingRates.length === 0 && selectedAddress && (
                  <div className="mt-5 rounded-xl bg-[#F8F8F4] p-4 text-sm text-[#77766F]">Tarif pengiriman akan ditampilkan setelah alamat dan produk berhasil diproses.</div>
                )}
              </section>

              {/* Products section */}
              <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-[#66715E]" />

                  <h2 className="text-lg font-semibold text-[#344735]">Produk Pesanan</h2>
                </div>

                <p className="mt-2 text-sm text-[#77766F]">{preview.items.length} produk dipilih untuk checkout.</p>

                <div className="mt-5 divide-y divide-[#EEE9E0]">
                  {preview.items.map((item) => (
                    <div key={item.key} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F2EFE8] sm:h-24 sm:w-24">
                        {item.image ? (
                          <Image src={item.image} alt={item.name} fill sizes="96px" className="object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <ShoppingBag className="h-7 w-7 text-[#A6A397]" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug text-[#344735]">{item.name}</p>

                        <p className="mt-1 text-xs text-[#77766F]">{item.variantName}</p>

                        {item.sku && <p className="mt-1 text-xs text-[#99978F]">SKU: {item.sku}</p>}

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-[#77766F]">Qty: {item.quantity}</p>

                          <div className="text-right">
                            {item.discount > 0 && <p className="text-xs text-[#99978F] line-through">{formatCurrency(item.subtotal)}</p>}

                            <p className="text-sm font-semibold text-[#344735]">{formatCurrency(item.total)}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Order summary */}
            <aside className="lg:sticky lg:top-6 lg:self-start">
              <div className="rounded-2xl border border-[#E8E1D5] bg-white p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-[#344735]">Ringkasan Pesanan</h2>

                <div className="mt-5 space-y-3 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-[#77766F]">Subtotal produk</span>
                    <span className="text-right font-medium text-[#344735]">{formatCurrency(subtotal)}</span>
                  </div>

                  {discountTotal > 0 && (
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-[#66715E]">Diskon produk</span>
                      <span className="text-right font-medium text-[#66715E]">-{formatCurrency(discountTotal)}</span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-4">
                    <span className="text-[#77766F]">Ongkos pengiriman</span>

                    <span className="text-right font-medium text-[#344735]">{selectedShipping ? formatCurrency(shippingFee) : "Belum dipilih"}</span>
                  </div>
                </div>

                <div className="my-5 border-t border-dashed border-[#DCD5C8]" />

                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-[#344735]">Total Pembayaran</span>

                  <span className="text-right text-xl font-semibold text-[#344735]">{formatCurrency(checkoutTotal)}</span>
                </div>

                <div className="mt-5 rounded-xl bg-[#F4F6F0] p-3">
                  <p className="text-xs leading-relaxed text-[#66715E]">Total pembayaran merupakan subtotal produk setelah diskon ditambah ongkos pengiriman yang dipilih.</p>
                </div>

                {/* Order creation error */}
                {orderError && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="text-sm font-medium text-red-700">Pesanan belum berhasil dibuat</p>

                    <p className="mt-1 text-sm text-red-600">{orderError}</p>
                  </div>
                )}

                {/* Create Order Button */}
                <button
                  type="button"
                  onClick={handleCreateOrder}
                  disabled={isSubmittingOrder || isShippingLoading || !selectedAddress || !selectedShipping || Boolean(shippingError) || shippingRates.length === 0}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#344735] px-5 py-3.5 text-sm font-medium text-white transition hover:bg-[#263627] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmittingOrder ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Membuat Pesanan...
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />
                      Buat Pesanan
                    </>
                  )}
                </button>

                <p className="mt-3 text-center text-xs leading-relaxed text-[#99978F]">Pesanan akan dibuat setelah alamat dan layanan pengiriman dipilih. Pembayaran akan dilakukan pada tahap berikutnya.</p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
