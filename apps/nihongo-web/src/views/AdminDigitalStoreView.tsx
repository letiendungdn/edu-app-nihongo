'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { adjustAdminStoreStock, fetchAdminStoreProducts, saveAdminStoreProduct } from '@/api';
import { useAuth } from '@/hooks/useAuth';
import type { AdminDigitalProduct, DigitalProductKind } from '@/types/api';
import './StoreView.css';

type ProductForm = {
  slug: string;
  kind: DigitalProductKind;
  title: string;
  description: string;
  price: string;
  accessUrl: string;
  imageUrl: string;
};

const EMPTY_FORM: ProductForm = {
  slug: '',
  kind: 'COURSE',
  title: '',
  description: '',
  price: '',
  accessUrl: '',
  imageUrl: '',
};

function formatPrice(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

function formFromProduct(product: AdminDigitalProduct): ProductForm {
  return {
    slug: product.slug,
    kind: product.kind,
    title: product.title,
    description: product.description,
    price: (product.priceUsdCents / 100).toFixed(2),
    accessUrl: product.accessUrl,
    imageUrl: product.imageUrl ?? '',
  };
}

export default function AdminDigitalStoreView() {
  const { token } = useAuth();
  const [products, setProducts] = useState<AdminDigitalProduct[]>([]);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stockRequestCounts, setStockRequestCounts] = useState<Record<number, number>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const stockRequestIds = useRef(new Map<number, number>());

  const refresh = useCallback(async () => {
    if (!token) return;
    const items = await fetchAdminStoreProducts(token);
    setProducts(items);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void refresh()
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : 'Không tải được sản phẩm'),
      )
      .finally(() => setLoading(false));
  }, [refresh, token]);

  function setField<K extends keyof ProductForm>(key: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function edit(product: AdminDigitalProduct) {
    setEditingId(product.id);
    setForm(formFromProduct(product));
    setError('');
    setMessage('');
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const price = Number(form.price);
    const priceUsdCents = Math.round(price * 100);
    if (!Number.isFinite(price) || priceUsdCents < 50) {
      setError('Giá sản phẩm phải từ $0.50 trở lên.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveAdminStoreProduct(
        token,
        {
          slug: form.slug.trim(),
          kind: form.kind,
          title: form.title.trim(),
          description: form.description.trim(),
          priceUsdCents,
          accessUrl: form.accessUrl.trim(),
          imageUrl: form.imageUrl.trim() || null,
        },
        editingId ?? undefined,
      );
      await refresh();
      setMessage(editingId ? 'Đã cập nhật sản phẩm.' : 'Đã tạo sản phẩm.');
      resetForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể lưu sản phẩm');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(product: AdminDigitalProduct) {
    if (!token) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveAdminStoreProduct(
        token,
        {
          slug: product.slug,
          kind: product.kind,
          title: product.title,
          description: product.description,
          priceUsdCents: product.priceUsdCents,
          accessUrl: product.accessUrl,
          imageUrl: product.imageUrl,
          active: !product.active,
        },
        product.id,
      );
      await refresh();
      setMessage(product.active ? 'Đã ẩn sản phẩm khỏi cửa hàng.' : 'Đã mở bán sản phẩm.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể cập nhật sản phẩm');
    } finally {
      setSaving(false);
    }
  }

  async function adjustStock(product: AdminDigitalProduct, delta: -1 | 1) {
    if (!token) return;
    const requestId = (stockRequestIds.current.get(product.id) ?? 0) + 1;
    stockRequestIds.current.set(product.id, requestId);
    setStockRequestCounts((current) => ({
      ...current,
      [product.id]: (current[product.id] ?? 0) + 1,
    }));
    try {
      const updated = await adjustAdminStoreStock(token, product.id, delta);
      setProducts((current) =>
        current.map((item) =>
          item.id === updated.id && updated.stockVersion >= item.stockVersion ? updated : item,
        ),
      );
      if (stockRequestIds.current.get(product.id) === requestId) {
        setError('');
        setMessage(`Tồn kho “${product.title}”: ${updated.stockQuantity} cuốn.`);
      }
    } catch (cause) {
      if (stockRequestIds.current.get(product.id) === requestId) {
        setError(cause instanceof Error ? cause.message : 'Không thể cập nhật tồn kho');
      }
    } finally {
      setStockRequestCounts((current) => {
        const remaining = (current[product.id] ?? 1) - 1;
        const next = { ...current };
        if (remaining > 0) next[product.id] = remaining;
        else delete next[product.id];
        return next;
      });
    }
  }

  return (
    <div className="admin-dashboard admin-dashboard--wide">
      <header className="admin-topbar glass-panel">
        <div>
          <h1>Cửa hàng số</h1>
          <p>
            Danh mục thực hành Stripe test; không dùng giao dịch thật. Giá được lưu bằng cent USD.
            Hãy bảo vệ riêng nội dung ở đường dẫn truy cập trước khi mở bán.
          </p>
        </div>
      </header>

      {error && <div className="admin-alert admin-alert--error">{error}</div>}
      {message && <div className="admin-alert admin-alert--success">{message}</div>}

      <form className="store-admin-form glass-panel" onSubmit={(event) => void submit(event)}>
        <h2>{editingId ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}</h2>
        <div className="store-admin-fields">
          <label>
            Slug
            <input
              required
              value={form.slug}
              onChange={(event) => setField('slug', event.target.value)}
              placeholder="jlpt-n5-course"
            />
          </label>
          <label>
            Loại
            <select
              value={form.kind}
              onChange={(event) => setField('kind', event.target.value as DigitalProductKind)}
            >
              <option value="COURSE">Khóa học</option>
              <option value="EBOOK">Sách số</option>
            </select>
          </label>
          <label>
            Tên sản phẩm
            <input
              required
              value={form.title}
              onChange={(event) => setField('title', event.target.value)}
            />
          </label>
          <label>
            Giá (USD)
            <input
              required
              type="number"
              min="0.50"
              step="0.01"
              value={form.price}
              onChange={(event) => setField('price', event.target.value)}
            />
          </label>
          <label className="store-admin-wide">
            Mô tả
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
            />
          </label>
          <label className="store-admin-wide">
            Đường dẫn nội dung trong ứng dụng
            <input
              required
              value={form.accessUrl}
              onChange={(event) => setField('accessUrl', event.target.value)}
              placeholder="/mori"
            />
            <small>
              Chỉ hiện liên kết trong thư viện người mua; trang đích vẫn cần tự kiểm tra quyền truy
              cập.
            </small>
          </label>
          <label className="store-admin-wide">
            URL ảnh (không bắt buộc)
            <input
              type="url"
              value={form.imageUrl}
              onChange={(event) => setField('imageUrl', event.target.value)}
            />
          </label>
        </div>
        <div className="store-admin-actions">
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
          </button>
          {editingId && (
            <button className="btn btn-outline" type="button" onClick={resetForm}>
              Hủy chỉnh sửa
            </button>
          )}
        </div>
      </form>

      <section className="glass-panel admin-recent">
        <h2>Danh mục ({products.length})</h2>
        {loading ? (
          <p>Đang tải...</p>
        ) : products.length === 0 ? (
          <p>Chưa có sản phẩm. Danh mục cửa hàng sẽ trống cho đến khi thêm sản phẩm tại đây.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Loại</th>
                  <th>Giá</th>
                  <th>Tồn kho</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <strong>{product.title}</strong>
                      <br />
                      <small>{product.slug}</small>
                    </td>
                    <td>{product.kind === 'COURSE' ? 'Khóa học' : 'Sách số'}</td>
                    <td>{formatPrice(product.priceUsdCents)}</td>
                    <td>
                      <div className="store-stock-controls">
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          aria-label={`Giảm tồn kho ${product.title}`}
                          disabled={product.stockQuantity < 1}
                          onClick={() => void adjustStock(product, -1)}
                        >
                          −
                        </button>
                        <strong aria-live="polite">{product.stockQuantity}</strong>
                        <button
                          className="btn btn-outline btn-sm"
                          type="button"
                          aria-label={`Tăng tồn kho ${product.title}`}
                          onClick={() => void adjustStock(product, 1)}
                        >
                          +
                        </button>
                      </div>
                      {stockRequestCounts[product.id] > 0 && <small>Đang cập nhật…</small>}
                    </td>
                    <td>{product.active ? 'Đang bán' : 'Đã ẩn'}</td>
                    <td className="store-admin-row-actions">
                      <button
                        className="btn btn-outline btn-sm"
                        type="button"
                        onClick={() => edit(product)}
                      >
                        Sửa
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        type="button"
                        disabled={saving}
                        onClick={() => void toggleActive(product)}
                      >
                        {product.active ? 'Ẩn' : 'Mở bán'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
