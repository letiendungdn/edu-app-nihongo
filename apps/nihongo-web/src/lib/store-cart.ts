const CART_STORAGE_KEY = 'nihongo-digital-store-cart';

export interface StoreCartItem {
  productId: number;
  quantity: number;
}

export function readStoreCart(): StoreCartItem[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? '[]');
    if (Array.isArray(parsed)) {
      const items = parsed.map((item) => {
        if (Number.isSafeInteger(item) && item > 0) {
          return { productId: item, quantity: 1 };
        }
        if (item && typeof item === 'object') {
          const candidate = item as { productId?: unknown; quantity?: unknown };
          if (
            Number.isSafeInteger(candidate.productId) &&
            Number(candidate.productId) > 0 &&
            Number.isSafeInteger(candidate.quantity) &&
            Number(candidate.quantity) > 0 &&
            Number(candidate.quantity) <= 20
          ) {
            return {
              productId: Number(candidate.productId),
              quantity: Number(candidate.quantity),
            };
          }
        }
        return null;
      });
      if (items.every((item) => item !== null)) {
        const uniqueItems = new Map<number, StoreCartItem>();
        for (const item of items) {
          if (!item) continue;
          const current = uniqueItems.get(item.productId);
          uniqueItems.set(item.productId, {
            productId: item.productId,
            quantity: Math.min(20, (current?.quantity ?? 0) + item.quantity),
          });
        }
        return [...uniqueItems.values()];
      }
    }
  } catch {
    window.localStorage.removeItem(CART_STORAGE_KEY);
  }
  return [];
}

export function writeStoreCart(items: StoreCartItem[]): void {
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
}
