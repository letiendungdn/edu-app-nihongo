'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Elements } from '@stripe/react-stripe-js';
import { useRouter, useSearchParams } from 'next/navigation';
import { confirmStoreCheckout, createStoreCheckout, fetchStoreProducts } from '@/api';
import StorePaymentForm from '@/components/StorePaymentForm';
import { useAuth } from '@/hooks/useAuth';
import { loginUrlFor } from '@/hooks/useRequireAuth';
import {
  buildStripeElementsOptions,
  isStripeTestConfigured,
  stripePromise,
} from '@/lib/stripe-client';
import { readStoreCart, writeStoreCart, type StoreCartItem } from '@/lib/store-cart';
import type { DigitalProduct } from '@/types/api';
import './StoreView.css';

function formatPrice(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export default function StoreCartView() {
  const queryClient = useQueryClient();
  const { token, authReady, isAuthenticated } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnOrderId = Number(searchParams.get('orderId'));
  const [cartItems, setCartItems] = useState<StoreCartItem[]>([]);
  const [products, setProducts] = useState<DigitalProduct[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [checkout, setCheckout] = useState<{
    orderId: number;
    clientSecret: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmStartedFor = useRef<number | null>(null);

  useEffect(() => {
    setCartItems(readStoreCart());
    setCartReady(true);
    void fetchStoreProducts()
      .then(setProducts)
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : 'Không tải được sản phẩm'),
      );
  }, []);

  useEffect(() => {
    if (!Number.isSafeInteger(returnOrderId) || returnOrderId <= 0 || !authReady) return;
    if (!isAuthenticated || !token) {
      router.replace(loginUrlFor(`/cart?orderId=${returnOrderId}`));
      return;
    }
    if (confirmStartedFor.current === returnOrderId) return;
    confirmStartedFor.current = returnOrderId;
    setBusy(true);
    void confirmStoreCheckout(token, returnOrderId)
      .then(() => {
        writeStoreCart([]);
        void queryClient.invalidateQueries();
        router.replace('/my-library?purchase=success');
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Không thể xác nhận đơn hàng');
        router.replace('/cart');
      })
      .finally(() => setBusy(false));
  }, [authReady, isAuthenticated, queryClient, returnOrderId, router, token]);

  const cartLines = cartItems.flatMap((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    return product ? [{ product, quantity: item.quantity }] : [];
  });
  const unavailableCount = cartItems.filter(
    (item) => !products.some((product) => product.id === item.productId),
  ).length;
  const overStockCount = cartLines.filter(
    ({ product, quantity }) => quantity > product.stockQuantity,
  ).length;
  const totalCents = cartLines.reduce(
    (total, { product, quantity }) => total + product.priceUsdCents * quantity,
    0,
  );
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);

  function removeFromCart(productId: number) {
    const next = cartItems.filter((item) => item.productId !== productId);
    setCartItems(next);
    writeStoreCart(next);
    setCheckout(null);
  }

  function changeQuantity(productId: number, delta: -1 | 1) {
    if (busy || checkout) return;
    const line = cartItems.find((item) => item.productId === productId);
    const product = products.find((item) => item.id === productId);
    if (!line || !product) return;
    const quantity = line.quantity + delta;
    if (quantity < 1 || quantity > Math.min(20, product.stockQuantity)) {
      setError('Số lượng đã chạm giới hạn tồn kho.');
      return;
    }
    const next = cartItems.map((item) =>
      item.productId === productId ? { ...item, quantity } : item,
    );
    setCartItems(next);
    writeStoreCart(next);
    setError('');
  }

  const handleSuccess = useCallback(async () => {
    if (!token || !checkout) return;
    await confirmStoreCheckout(token, checkout.orderId);
    await queryClient.invalidateQueries();
    writeStoreCart([]);
    setCartItems([]);
    router.push('/my-library?purchase=success');
  }, [checkout, queryClient, router, token]);

  async function startCheckout() {
    if (!authReady) return;
    if (!isAuthenticated || !token) {
      router.push(loginUrlFor('/cart'));
      return;
    }
    if (cartLines.length === 0 || unavailableCount > 0 || overStockCount > 0) {
      setError('Hãy xóa sản phẩm không còn bán trước khi thanh toán.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await createStoreCheckout(
        token,
        cartLines.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
        })),
      );
      if (result.alreadyPaid) {
        await queryClient.invalidateQueries();
        writeStoreCart([]);
        router.push('/my-library?purchase=success');
        return;
      }
      if (!result.clientSecret) {
        throw new Error('Stripe chưa trả về thông tin thanh toán');
      }
      setCheckout({
        orderId: result.orderId,
        clientSecret: result.clientSecret,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Không thể khởi tạo thanh toán';
      setError(message);
      try {
        setProducts(await fetchStoreProducts());
      } catch (refreshError) {
        const refreshMessage =
          refreshError instanceof Error ? refreshError.message : 'Không thể cập nhật tồn kho';
        setError(`${message} (${refreshMessage})`);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!cartReady || (busy && returnOrderId > 0)) {
    return <div className="page-loading">Đang xác nhận đơn hàng...</div>;
  }

  return (
    <main className="container store-page">
      <header className="store-header">
        <div>
          <p className="store-eyebrow">DIGITAL STORE</p>
          <h1>Giỏ hàng</h1>
          <p>Stripe test mode · không thu tiền thật · tồn kho được xác nhận lại tại máy chủ.</p>
        </div>
        <Link className="btn btn-outline" href="/shop">
          Tiếp tục mua sắm ({cartCount})
        </Link>
      </header>

      {error && (
        <p className="store-error" role="alert">
          {error}
        </p>
      )}
      {unavailableCount > 0 && (
        <p className="store-error" role="alert">
          {unavailableCount} sản phẩm trong giỏ đã ngừng bán. Hãy xóa khỏi giỏ để tiếp tục.
        </p>
      )}
      {overStockCount > 0 && (
        <p className="store-error" role="alert">
          Tồn kho vừa thay đổi. Giảm số lượng hoặc tải lại cửa hàng trước khi thanh toán.
        </p>
      )}

      {cartLines.length === 0 ? (
        <section className="store-empty glass-panel">
          <h2>Giỏ hàng đang trống</h2>
          <Link className="btn btn-primary" href="/shop">
            Xem cửa hàng
          </Link>
        </section>
      ) : (
        <div className="store-cart-layout">
          <section className="store-cart-items">
            {cartLines.map(({ product, quantity }) => (
              <article className="store-cart-item glass-panel" key={product.id}>
                <div>
                  <span className="store-kind">
                    {product.kind === 'COURSE' ? 'Khóa học' : 'Sách số'}
                  </span>
                  <h2>{product.title}</h2>
                  <p>{formatPrice(product.priceUsdCents)} mỗi cuốn</p>
                  <small className="store-muted">Còn {product.stockQuantity} cuốn</small>
                </div>
                <div className="store-cart-actions">
                  <div className="store-quantity-controls" aria-label={`Số lượng ${product.title}`}>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => changeQuantity(product.id, -1)}
                      disabled={busy || Boolean(checkout) || quantity <= 1}
                      aria-label={`Giảm số lượng ${product.title}`}
                    >
                      −
                    </button>
                    <span>{quantity}</span>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => changeQuantity(product.id, 1)}
                      disabled={
                        busy || Boolean(checkout) || quantity >= Math.min(20, product.stockQuantity)
                      }
                      aria-label={`Tăng số lượng ${product.title}`}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => removeFromCart(product.id)}
                    disabled={busy || Boolean(checkout)}
                  >
                    Xóa
                  </button>
                </div>
              </article>
            ))}
            <section className="store-total glass-panel">
              <span>Tổng cộng</span>
              <strong>{formatPrice(totalCents)}</strong>
              <small>Thanh toán một lần · USD</small>
            </section>
          </section>

          <aside className="store-checkout glass-panel">
            <h2>Thanh toán an toàn</h2>
            {!checkout ? (
              <>
                {!isStripeTestConfigured() && (
                  <p className="store-error">
                    Chỉ cho phép Stripe test key (pk_test_...) ở cửa hàng thực hành.
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    busy ||
                    !authReady ||
                    !isStripeTestConfigured() ||
                    unavailableCount > 0 ||
                    overStockCount > 0
                  }
                  onClick={() => void startCheckout()}
                >
                  {busy ? 'Đang chuẩn bị...' : 'Thanh toán qua Stripe'}
                </button>
              </>
            ) : (
              <Elements
                stripe={stripePromise}
                options={buildStripeElementsOptions(checkout.clientSecret)}
              >
                <StorePaymentForm
                  returnPath={`/cart?orderId=${checkout.orderId}`}
                  onSuccess={handleSuccess}
                />
              </Elements>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
