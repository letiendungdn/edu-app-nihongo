'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Elements } from '@stripe/react-stripe-js';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  confirmStoreCheckout,
  createStoreCheckout,
  fetchStoreProducts,
} from '@/api';
import StorePaymentForm from '@/components/StorePaymentForm';
import { useAuth } from '@/hooks/useAuth';
import { loginUrlFor } from '@/hooks/useRequireAuth';
import {
  buildStripeElementsOptions,
  isStripeConfigured,
  stripePromise,
} from '@/lib/stripe-client';
import { readStoreCart, writeStoreCart } from '@/lib/store-cart';
import type { DigitalProduct } from '@/types/api';
import './StoreView.css';

function formatPrice(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export default function StoreCartView() {
  const { token, authReady, isAuthenticated } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnOrderId = Number(searchParams.get('orderId'));
  const [cartIds, setCartIds] = useState<number[]>([]);
  const [products, setProducts] = useState<DigitalProduct[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [checkout, setCheckout] = useState<{ orderId: number; clientSecret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmStartedFor = useRef<number | null>(null);

  useEffect(() => {
    setCartIds(readStoreCart());
    setCartReady(true);
    void fetchStoreProducts()
      .then(setProducts)
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Không tải được sản phẩm'));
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
        router.replace('/my-library?purchase=success');
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : 'Không thể xác nhận đơn hàng');
        router.replace('/cart');
      })
      .finally(() => setBusy(false));
  }, [authReady, isAuthenticated, returnOrderId, router, token]);

  const selectedProducts = products.filter((product) => cartIds.includes(product.id));
  const unavailableCount = cartIds.length - selectedProducts.length;
  const totalCents = selectedProducts.reduce(
    (total, product) => total + product.priceUsdCents,
    0,
  );

  function removeFromCart(productId: number) {
    const next = cartIds.filter((id) => id !== productId);
    setCartIds(next);
    writeStoreCart(next);
    setCheckout(null);
  }

  const handleSuccess = useCallback(async () => {
    if (!token || !checkout) return;
    await confirmStoreCheckout(token, checkout.orderId);
    writeStoreCart([]);
    setCartIds([]);
    router.push('/my-library?purchase=success');
  }, [checkout, router, token]);

  async function startCheckout() {
    if (!authReady) return;
    if (!isAuthenticated || !token) {
      router.push(loginUrlFor('/cart'));
      return;
    }
    if (selectedProducts.length === 0 || unavailableCount > 0) {
      setError('Hãy xóa sản phẩm không còn bán trước khi thanh toán.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await createStoreCheckout(
        token,
        selectedProducts.map((product) => product.id),
      );
      if (result.alreadyPaid) {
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
      setError(cause instanceof Error ? cause.message : 'Không thể khởi tạo thanh toán');
    } finally {
      setBusy(false);
    }
  }

  if (!cartReady || busy && returnOrderId > 0) {
    return <div className="page-loading">Đang xác nhận đơn hàng...</div>;
  }

  return (
    <main className="container store-page">
      <header className="store-header">
        <div>
          <p className="store-eyebrow">DIGITAL STORE</p>
          <h1>Giỏ hàng</h1>
          <p>Giá được xác nhận lại từ máy chủ trước khi thanh toán.</p>
        </div>
        <Link className="btn btn-outline" href="/shop">Tiếp tục mua sắm</Link>
      </header>

      {error && <p className="store-error" role="alert">{error}</p>}
      {unavailableCount > 0 && (
        <p className="store-error" role="alert">
          {unavailableCount} sản phẩm trong giỏ đã ngừng bán. Hãy xóa khỏi giỏ để tiếp tục.
        </p>
      )}

      {selectedProducts.length === 0 ? (
        <section className="store-empty glass-panel">
          <h2>Giỏ hàng đang trống</h2>
          <Link className="btn btn-primary" href="/shop">Xem cửa hàng</Link>
        </section>
      ) : (
        <div className="store-cart-layout">
          <section className="store-cart-items">
            {selectedProducts.map((product) => (
              <article className="store-cart-item glass-panel" key={product.id}>
                <div>
                  <span className="store-kind">
                    {product.kind === 'COURSE' ? 'Khóa học' : 'Sách số'}
                  </span>
                  <h2>{product.title}</h2>
                  <p>{formatPrice(product.priceUsdCents)}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => removeFromCart(product.id)}
                >
                  Xóa
                </button>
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
                {!isStripeConfigured() && (
                  <p className="store-error">Stripe chưa được cấu hình cho ứng dụng.</p>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    busy ||
                    !authReady ||
                    !isStripeConfigured() ||
                    unavailableCount > 0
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
