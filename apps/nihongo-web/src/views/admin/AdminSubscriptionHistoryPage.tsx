'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchAdminSubscriptionHistory } from '@/api';
import SubscriptionHistory from '@/components/SubscriptionHistory';
import { useAuth } from '@/hooks/useAuth';
import { useAdminUsersQuery } from '@/hooks/queries';
import type { AdminSubscriptionHistory } from '@/types/api';
import { ApiError } from '@/types/api';

const PAGE_SIZE = 30;

export default function AdminSubscriptionHistoryPage() {
  const { token, logout } = useAuth();
  const { data: users } = useAdminUsersQuery();
  const [userId, setUserId] = useState<number | ''>('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminSubscriptionHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError('');

    void fetchAdminSubscriptionHistory(token, {
      userId: userId === '' ? undefined : userId,
      page,
      limit: PAGE_SIZE,
    })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : 'Không tải được lịch sử gói'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, userId, page, reloadKey]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="admin-dashboard admin-dashboard--wide">
      <header className="admin-topbar glass-panel">
        <div>
          <h1>Lịch sử gói subscription</h1>
          <p>
            <Link href="/admin">← Dashboard</Link> · Lịch sử dùng thử, đổi gói
            và hủy
          </p>
        </div>
        <div className="admin-topbar-actions">
          <Link href="/admin/payments" className="btn btn-outline">
            Thanh toán
          </Link>
          <button type="button" className="btn btn-outline" onClick={reload}>
            Làm mới
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void logout()}
          >
            Đăng xuất
          </button>
          <Link href="/" className="btn btn-primary">
            App học
          </Link>
        </div>
      </header>

      <section className="glass-panel admin-filters">
        <label>
          User
          <select
            value={userId}
            onChange={(event) => {
              setUserId(event.target.value ? Number(event.target.value) : '');
              setPage(1);
            }}
          >
            <option value="">Tất cả users</option>
            {users?.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name ? `${user.name} · ` : ''}
                {user.email}
              </option>
            ))}
          </select>
        </label>
        <div className="admin-filters-meta">
          {data ? `${data.total} sự kiện` : '—'}
        </div>
      </section>

      {error && <div className="admin-alert admin-alert--error">{error}</div>}

      <SubscriptionHistory
        events={data?.items ?? []}
        loading={loading}
        showUser
        title="Sự kiện subscription"
      />

      {!loading && !error && totalPages > 1 && (
        <div className="admin-pagination">
          <button
            type="button"
            className="btn btn-outline"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            ← Trước
          </button>
          <span>
            Trang {page} / {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-outline"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Sau →
          </button>
        </div>
      )}
    </div>
  );
}
