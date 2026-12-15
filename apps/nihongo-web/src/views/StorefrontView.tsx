'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchStoreProducts } from '@/api';
import { readStoreCart, writeStoreCart, type StoreCartItem } from '@/lib/store-cart';
import type { DigitalProduct } from '@/types/api';
import './StoreView.css';

function formatPrice(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export default function StorefrontView() {
  const [products, setProducts] = useState<DigitalProduct[]>([]);
  const [cartItems, setCartItems] = useState<StoreCartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setCartItems(readStoreCart());
    void fetchStoreProducts()
      .then(setProducts)
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : 'Không tải được cửa hàng'),
      )
      .finally(() => setLoading(false));
  }, []);

  function addToCart(product: DigitalProduct) {
    if (product.stockQuantity < 1) {
      setMessage('Sản phẩm hiện đã hết hàng.');
      return;
    }
    if (cartItems.some((item) => item.productId === product.id)) {
      setMessage('Sản phẩm đã có trong giỏ hàng.');
      return;
    }
    const next = [...cartItems, { productId: product.id, quantity: 1 }];
    setCartItems(next);
    writeStoreCart(next);
    setMessage(`Đã thêm “${product.title}” vào giỏ hàng.`);
  }
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);

  return (
    <main className="container store-page">
      <header className="store-header">
        <div>
          <p className="store-eyebrow">日本語のデジタルストア</p>
          <h1>Cửa hàng tiếng Nhật</h1>
          <p>Học liệu thực hành · Stripe test mode · không thu tiền thật.</p>
        </div>
        <Link className="btn btn-outline" href="/cart">
          Giỏ hàng ({cartCount})
        </Link>
      </header>

      {message && (
        <p className="store-notice" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="store-error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <div className="page-loading">Đang tải sản phẩm...</div>
      ) : products.length === 0 ? (
        <section className="store-empty glass-panel">
          <h2>Cửa hàng đang chuẩn bị</h2>
          <p>Hiện chưa có sản phẩm được mở bán. Vui lòng quay lại sau.</p>
        </section>
      ) : (
        <section className="store-grid" aria-label="Danh sách sản phẩm">
          {products.map((product) => {
            const inCart = cartItems.some((item) => item.productId === product.id);
            return (
              <article className="store-product glass-panel" key={product.id}>
                <span className="store-kind">
                  {product.kind === 'COURSE' ? 'Khóa học' : 'Sách số'}
                </span>
                <h2>{product.title}</h2>
                <p>{product.description}</p>
                <p className="store-stock">
                  {product.stockQuantity > 0 ? `Còn ${product.stockQuantity} cuốn` : 'Hết hàng'}
                </p>
                <div className="store-product-footer">
                  <strong>{formatPrice(product.priceUsdCents)}</strong>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => addToCart(product)}
                    disabled={inCart || product.stockQuantity < 1}
                  >
                    {inCart ? 'Đã thêm' : product.stockQuantity < 1 ? 'Hết hàng' : 'Thêm vào giỏ'}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
