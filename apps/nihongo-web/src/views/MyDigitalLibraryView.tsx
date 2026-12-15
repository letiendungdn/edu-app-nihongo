'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { fetchMyDigitalLibrary, fetchMyStoreOrders } from '@/api';
import { useAuth } from '@/hooks/useAuth';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import type { DigitalLibraryItem, StoreOrder } from '@/types/api';
import './StoreView.css';

function formatPrice(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export default function MyDigitalLibraryView() {
  const { token } = useAuth();
  const { ready } = useRequireAuth();
  const searchParams = useSearchParams();
  const [library, setLibrary] = useState<DigitalLibraryItem[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready || !token) return;
    void Promise.all([fetchMyDigitalLibrary(token), fetchMyStoreOrders(token)])
      .then(([items, orderHistory]) => {
        setLibrary(items);
        setOrders(orderHistory);
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : 'Không tải được thư viện'),
      )
      .finally(() => setLoading(false));
  }, [ready, token]);

  return (
    <main className="container store-page">
      <header className="store-header">
        <div>
          <p className="store-eyebrow">MY DIGITAL LIBRARY</p>
          <h1>Thư viện đã mua</h1>
          <p>Truy cập khóa học và sách số gắn với tài khoản của bạn.</p>
        </div>
        <Link className="btn btn-outline" href="/shop">
          Đến cửa hàng
        </Link>
      </header>

      {searchParams.get('purchase') === 'success' && (
        <p className="store-notice" role="status">
          Thanh toán thành công. Sản phẩm đã được thêm vào thư viện.
        </p>
      )}
      {error && (
        <p className="store-error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <div className="page-loading">Đang tải thư viện...</div>
      ) : (
        <>
          <section>
            <h2>Sản phẩm của tôi</h2>
            {library.length === 0 ? (
              <div className="store-empty glass-panel">
                <p>Bạn chưa có sản phẩm nào.</p>
                <Link className="btn btn-primary" href="/shop">
                  Khám phá cửa hàng
                </Link>
              </div>
            ) : (
              <div className="store-grid">
                {library.map((item) => (
                  <article className="store-product glass-panel" key={item.id}>
                    <span className="store-kind">
                      {item.kind === 'COURSE' ? 'Khóa học' : 'Sách số'}
                    </span>
                    <h2>{item.title}</h2>
                    <p>
                      Đã mua {new Date(item.grantedAt).toLocaleDateString('vi-VN')} ·{' '}
                      {formatPrice(item.priceUsdCents)}
                    </p>
                    <Link className="btn btn-primary" href={item.accessUrl}>
                      Mở sản phẩm
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="store-orders">
            <h2>Lịch sử đơn hàng</h2>
            {orders.length === 0 ? (
              <p className="store-muted">Chưa có đơn hàng.</p>
            ) : (
              <div className="store-order-list">
                {orders.map((order) => (
                  <article className="store-order glass-panel" key={order.id}>
                    <div>
                      <strong>Đơn #{order.id}</strong>
                      <span>
                        {order.items
                          .map((item) => `${item.titleSnapshot} × ${item.quantity}`)
                          .join(', ')}
                      </span>
                    </div>
                    <div>
                      <strong>{formatPrice(order.amountUsdCents)}</strong>
                      <span>
                        {order.status} · {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
