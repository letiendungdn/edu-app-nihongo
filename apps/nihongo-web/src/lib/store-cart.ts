const CART_STORAGE_KEY = 'nihongo-digital-store-cart';

export function readStoreCart(): number[] {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(CART_STORAGE_KEY) ?? '[]',
    );
    if (
      Array.isArray(parsed) &&
      parsed.every((id) => Number.isSafeInteger(id) && id > 0)
    ) {
      return [...new Set(parsed as number[])];
    }
  } catch {
    window.localStorage.removeItem(CART_STORAGE_KEY);
  }
  return [];
}

export function writeStoreCart(productIds: number[]): void {
  window.localStorage.setItem(
    CART_STORAGE_KEY,
    JSON.stringify([...new Set(productIds)]),
  );
}
