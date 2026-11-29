"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, Minus, Plus, RefreshCw, ShoppingBag, Trash2 } from "lucide-react";

import { CartService, CartServiceError } from "@/features/cart/services/cart-service";
import { useNotification } from "@/components/ui/notification-provider";
import type { Cart } from "@/types/cart";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function CartContent() {
  const router = useRouter();
  const { notify } = useNotification();

  const [cart, setCart] = useState<Cart | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedVariantUuids, setSelectedVariantUuids] = useState<string[]>([]);

  const [updatingVariantUuid, setUpdatingVariantUuid] = useState<string | null>(null);

  const [removingVariantUuid, setRemovingVariantUuid] = useState<string | null>(null);

  const loadCart = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const data = await CartService.getCart();

      setCart(data);
      setSelectedVariantUuids(data.items.map((item) => item.variant.uuid).filter((uuid): uuid is string => uuid !== null));
    } catch (error) {
      setErrorMessage(error instanceof CartServiceError ? error.message : "Terjadi kesalahan saat memuat keranjang.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchCart = async () => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const data = await CartService.getCart();

        if (!isMounted) return;

        setCart(data);
        setSelectedVariantUuids(data.items.map((item) => item.variant.uuid).filter((uuid): uuid is string => uuid !== null));
      } catch (error) {
        if (!isMounted) return;

        setErrorMessage(error instanceof CartServiceError ? error.message : "Terjadi kesalahan saat memuat keranjang.");
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void fetchCart();

    return () => {
      isMounted = false;
    };
  }, []);

  const selectedItems = useMemo(() => {
    if (!cart) return [];

    return cart.items.filter((item) => item.variant.uuid !== null && selectedVariantUuids.includes(item.variant.uuid));
  }, [cart, selectedVariantUuids]);

  const selectedItemsCount = useMemo(() => {
    return selectedItems.reduce((total, item) => total + item.quantity, 0);
  }, [selectedItems]);

  const selectedSubtotal = useMemo(() => {
    return selectedItems.reduce((total, item) => total + item.line_subtotal, 0);
  }, [selectedItems]);

  const selectedDiscountTotal = useMemo(() => {
    return selectedItems.reduce((total, item) => total + item.line_discount, 0);
  }, [selectedItems]);

  const selectedProductTotal = useMemo(() => {
    return selectedSubtotal - selectedDiscountTotal;
  }, [selectedSubtotal, selectedDiscountTotal]);

  const selectableVariantUuids = useMemo(() => {
    if (!cart) return [];

    return cart.items.map((item) => item.variant.uuid).filter((uuid): uuid is string => uuid !== null);
  }, [cart]);

  const isAllSelected = selectableVariantUuids.length > 0 && selectableVariantUuids.every((uuid) => selectedVariantUuids.includes(uuid));

  const handleToggleItem = (variantUuid: string) => {
    setSelectedVariantUuids((previous) => (previous.includes(variantUuid) ? previous.filter((uuid) => uuid !== variantUuid) : [...previous, variantUuid]));
  };

  const handleToggleAll = () => {
    if (isAllSelected) {
      setSelectedVariantUuids([]);
      return;
    }

    setSelectedVariantUuids(selectableVariantUuids);
  };

  const handleUpdateQuantity = async (variantUuid: string, quantity: number) => {
    if (quantity < 1) return;

    setUpdatingVariantUuid(variantUuid);

    try {
      const data = await CartService.updateItem(variantUuid, {
        quantity,
      });

      setCart(data);

      notify("success", {
        title: "Keranjang diperbarui",
        description: "Jumlah produk berhasil diperbarui.",
      });
    } catch (error) {
      notify("error", {
        title: "Gagal memperbarui keranjang",
        description: error instanceof CartServiceError ? error.message : "Terjadi kesalahan saat memperbarui jumlah produk.",
      });
    } finally {
      setUpdatingVariantUuid(null);
    }
  };

  const handleRemoveItem = async (variantUuid: string) => {
    setRemovingVariantUuid(variantUuid);

    try {
      const data = await CartService.removeItem(variantUuid);

      setCart(data);

      setSelectedVariantUuids((previous) => previous.filter((uuid) => uuid !== variantUuid));

      notify("success", {
        title: "Produk dihapus",
        description: "Produk berhasil dihapus dari keranjang.",
      });
    } catch (error) {
      notify("error", {
        title: "Gagal menghapus produk",
        description: error instanceof CartServiceError ? error.message : "Terjadi kesalahan saat menghapus produk.",
      });
    } finally {
      setRemovingVariantUuid(null);
    }
  };

  const handleCheckout = () => {
    const selectedUuids = selectedItems.map((item) => item.variant.uuid).filter((uuid): uuid is string => uuid !== null);

    if (selectedUuids.length === 0) {
      notify("error", {
        title: "Pilih produk terlebih dahulu",
        description: "Pilih minimal satu produk untuk melanjutkan checkout.",
      });

      return;
    }

    const params = new URLSearchParams({
      source: "cart",
      variants: selectedUuids.join(","),
    });

    router.push(`/checkout?${params.toString()}`);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <LoaderCircle className="size-8 animate-spin text-[#55745B]" />
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">{errorMessage}</p>

        <button type="button" onClick={() => void loadCart()} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#55745B] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#45634B]">
          <RefreshCw className="size-4" />
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E8E2D5] bg-white px-6 py-16 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-[#F5F1E8]">
          <ShoppingBag className="size-7 text-[#55745B]" />
        </div>

        <h2 className="mt-5 text-lg font-semibold text-[#263B2C]">Keranjang Belanja Kosong</h2>

        <p className="mt-2 text-sm text-[#77766D]">Yuk, temukan produk favoritmu dan tambahkan ke keranjang.</p>

        <Link href="/products" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#55745B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#45634B]">
          Mulai Belanja
          <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px]">
      {/* Cart Items */}
      <section className="overflow-hidden rounded-2xl border border-[#E8E2D5] bg-white">
        {/* Select All */}
        <div className="flex items-center gap-3 border-b border-[#E8E2D5] px-5 py-4">
          <input type="checkbox" checked={isAllSelected} onChange={handleToggleAll} className="size-4 cursor-pointer accent-[#55745B]" aria-label="Pilih semua produk" />

          <span className="text-sm font-medium text-[#263B2C]">Pilih Semua Produk</span>

          <span className="ml-auto text-sm text-[#77766D]">{cart.items.length} produk</span>
        </div>

        {/* Items */}
        <div className="divide-y divide-[#E8E2D5]">
          {cart.items.map((item, index) => {
            const variantUuid = item.variant.uuid;

            const itemKey = variantUuid ?? item.variant.sku ?? `${item.product.uuid ?? "product"}-${index}`;

            const isSelected = variantUuid !== null && selectedVariantUuids.includes(variantUuid);

            const isUpdating = variantUuid !== null && updatingVariantUuid === variantUuid;

            const isRemoving = variantUuid !== null && removingVariantUuid === variantUuid;

            const isMutating = isUpdating || isRemoving;

            const productName = item.product.name ?? "Produk";

            const productHref = item.product.slug ? `/products/${item.product.slug}` : "/products";

            return (
              <div key={itemKey} className="flex gap-4 px-4 py-5 sm:px-5">
                {/* Checkbox */}
                <div className="flex items-start pt-1">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={variantUuid === null || isMutating}
                    onChange={() => {
                      if (variantUuid !== null) {
                        handleToggleItem(variantUuid);
                      }
                    }}
                    className="size-4 cursor-pointer accent-[#55745B]"
                    aria-label={`Pilih ${productName}`}
                  />
                </div>

                {/* Product Image */}
                <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-[#F5F1E8] sm:size-24">
                  {item.product.image?.url ? (
                    <Image src={item.product.image.url} alt={productName} fill unoptimized sizes="96px" className="object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <ShoppingBag className="size-7 text-[#A5A092]" />
                    </div>
                  )}
                </div>

                {/* Product Info */}
                <div className="min-w-0 flex-1">
                  <Link href={productHref} className="line-clamp-2 text-sm font-semibold text-[#263B2C] transition hover:text-[#55745B]">
                    {productName}
                  </Link>

                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-[#77766D]">
                    {item.variant.color?.name && <span>Warna: {item.variant.color.name}</span>}

                    {item.variant.size?.name && <span>Ukuran: {item.variant.size.name}</span>}
                  </div>

                  {item.variant.sku && <p className="mt-1 text-xs text-[#99958A]">SKU: {item.variant.sku}</p>}

                  {/* Price */}
                  <div className="mt-3">
                    {item.line_discount > 0 && <p className="text-xs text-[#99958A] line-through">{formatCurrency(item.line_subtotal)}</p>}

                    <p className="text-sm font-semibold text-[#55745B]">{formatCurrency(item.line_total)}</p>
                  </div>

                  {/* Quantity & Remove */}
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#E8E2D5]">
                      <button
                        type="button"
                        disabled={variantUuid === null || item.quantity <= 1 || isMutating}
                        onClick={() => {
                          if (variantUuid !== null) {
                            void handleUpdateQuantity(variantUuid, item.quantity - 1);
                          }
                        }}
                        className="flex size-9 items-center justify-center text-[#55745B] transition hover:bg-[#F5F1E8] disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="size-3.5" />
                      </button>

                      <div className="flex h-9 min-w-10 items-center justify-center px-2 text-sm font-medium text-[#263B2C]">{isUpdating ? <LoaderCircle className="size-4 animate-spin" /> : item.quantity}</div>

                      <button
                        type="button"
                        disabled={variantUuid === null || isMutating}
                        onClick={() => {
                          if (variantUuid !== null) {
                            void handleUpdateQuantity(variantUuid, item.quantity + 1);
                          }
                        }}
                        className="flex size-9 items-center justify-center text-[#55745B] transition hover:bg-[#F5F1E8] disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={variantUuid === null || isMutating}
                      onClick={() => {
                        if (variantUuid !== null) {
                          void handleRemoveItem(variantUuid);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-red-500 transition hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isRemoving ? <LoaderCircle className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}

                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Summary */}
      <aside className="rounded-2xl border border-[#E8E2D5] bg-white p-5 lg:sticky lg:top-24">
        <h2 className="text-base font-semibold text-[#263B2C]">Ringkasan Belanja</h2>

        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-[#77766D]">Subtotal ({selectedItemsCount} item)</span>

            <span className="font-medium text-[#263B2C]">{formatCurrency(selectedSubtotal)}</span>
          </div>

          {selectedDiscountTotal > 0 && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-[#77766D]">Diskon Produk</span>

              <span className="font-medium text-green-700">-{formatCurrency(selectedDiscountTotal)}</span>
            </div>
          )}

          <div className="border-t border-[#E8E2D5] pt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-[#263B2C]">Total Produk</span>

              <span className="text-lg font-bold text-[#55745B]">{formatCurrency(selectedProductTotal)}</span>
            </div>

            <p className="mt-1 text-xs text-[#99958A]">Belum termasuk ongkos kirim.</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckout}
          disabled={selectedItems.length === 0}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#55745B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#45634B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Checkout
          <ArrowRight className="size-4" />
        </button>

        <Link href="/products" className="mt-3 flex w-full items-center justify-center rounded-xl border border-[#E8E2D5] px-5 py-3 text-sm font-medium text-[#55745B] transition hover:bg-[#F5F1E8]">
          Lanjut Belanja
        </Link>
      </aside>
    </div>
  );
}
