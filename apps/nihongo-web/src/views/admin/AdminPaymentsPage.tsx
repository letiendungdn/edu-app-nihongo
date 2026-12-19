"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  adminCancelSubscription,
  adminGrantProduct,
  adminGrantSubscription,
  adminRefundPayment,
  adminRevokeProduct,
  fetchAdminStoreProducts,
  fetchAdminUserEntitlements,
  fetchSubscriptionPlans,
} from "@/api";
import { useAuth } from "@/hooks/useAuth";
import { useAdminPaymentsQuery, useAdminUsersQuery } from "@/hooks/queries";
import type {
  AdminDigitalProduct,
  AdminPaymentRecord,
  AdminUserEntitlement,
  PaymentStatus,
  SubscriptionPlanConfig,
} from "@/types/api";
import { ApiError } from "@/types/api";
import "./AdminPages.css";

const STATUS_OPTIONS: Array<{ value: "" | PaymentStatus; label: string }> = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "SUCCEEDED", label: "Đã thanh toán" },
  { value: "PENDING", label: "Đang chờ" },
  { value: "FAILED", label: "Thất bại" },
  { value: "REFUNDED", label: "Đã hoàn tiền" },
  { value: "PARTIALLY_REFUNDED", label: "Hoàn một phần" },
];

function formatMoney(cents: number, currency: string): string {
  const amount = (cents / 100).toFixed(2);
  return currency === "USD" ? `$${amount}` : `${amount} ${currency}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusLabel(status: PaymentStatus): string {
  return STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

function formatRefundTotal(items: AdminPaymentRecord[] | undefined): string {
  if (!items) return "$0.00";
  const cents = items.reduce(
    (total, payment) => total + (payment.refundAmountCents ?? 0),
    0
  );
  return `$${(cents / 100).toFixed(2)}`;
}

const SUBSCRIPTION_STATUS_LABELS: Record<
  "ACTIVE" | "TRIALING" | "PAST_DUE" | "CANCELED" | "PAUSED",
  string
> = {
  ACTIVE: "Đang hoạt động",
  TRIALING: "Đang dùng thử",
  PAST_DUE: "Chờ thanh toán",
  CANCELED: "Đã hủy",
  PAUSED: "Tạm dừng",
};

function subscriptionPlanLabel(plan: string): string {
  return (
    {
      FREE: "Free",
      BASIC: "Basic",
      PRO: "Pro",
      PRO_ANNUAL: "Pro Annual",
    }[plan] ?? plan
  );
}

function paymentDescription(p: AdminPaymentRecord): string {
  if (p.session) {
    const coach = p.session.coach?.user?.name ?? "Coach";
    return `Coaching — ${coach}`;
  }
  if (p.subscription) {
    return `Gói ${p.subscription.plan}`;
  }
  if (p.storeOrder) {
    return `Cửa hàng — ${p.storeOrder.items
      .map((item) => item.titleSnapshot)
      .join(", ")}`;
  }
  return `Giao dịch #${p.id}`;
}

export default function AdminPaymentsPage() {
  const { token, logout } = useAuth();
  const queryClient = useQueryClient();

  const [userId, setUserId] = useState<number | "">("");
  const [status, setStatus] = useState<"" | PaymentStatus>("");
  const [page, setPage] = useState(1);
  const [refundingId, setRefundingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [grantPlan, setGrantPlan] = useState<"BASIC" | "PRO" | "PRO_ANNUAL">(
    "PRO"
  );
  const [products, setProducts] = useState<AdminDigitalProduct[]>([]);
  const [entitlements, setEntitlements] = useState<AdminUserEntitlement[]>([]);
  const [grantProductId, setGrantProductId] = useState<number | "">("");
  const [adminActionLoading, setAdminActionLoading] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const filters = {
    userId: userId === "" ? undefined : userId,
    status: status === "" ? undefined : status,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    page,
    limit: 30,
  };

  const { data: users } = useAdminUsersQuery();
  const { data, isLoading, isError, refetch, isFetching } =
    useAdminPaymentsQuery(filters);
  const selectedUser = users?.find((user) => user.id === userId);
  const selectedSubscription = selectedUser?.subscription ?? null;
  const selectedSubscriptionLabel = selectedSubscription
    ? `${subscriptionPlanLabel(selectedSubscription.plan)} · ${
        SUBSCRIPTION_STATUS_LABELS[
          selectedSubscription.status as keyof typeof SUBSCRIPTION_STATUS_LABELS
        ] ?? selectedSubscription.status
      }${selectedSubscription.cancelAtPeriodEnd ? " · Hủy cuối kỳ" : ""}`
    : "Chưa có gói";

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  useEffect(() => {
    if (!token) return;
    void Promise.all([fetchSubscriptionPlans(), fetchAdminStoreProducts(token)])
      .then(([planData, productData]) => {
        setPlans(planData.filter((plan) => plan.plan !== "FREE"));
        setProducts(productData);
      })
      .catch((err) => {
        setError(
          err instanceof ApiError
            ? err.message
            : "Không tải được dữ liệu quản trị"
        );
      });
  }, [token]);

  useEffect(() => {
    if (!token || userId === "") {
      setEntitlements([]);
      return;
    }
    void fetchAdminUserEntitlements(token, userId)
      .then(setEntitlements)
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message : "Không tải được quyền sở hữu"
        );
      });
  }, [token, userId]);

  async function handleGrantSubscription() {
    if (!token || userId === "") return;
    setAdminActionLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await adminGrantSubscription(token, userId, grantPlan);
      setMessage(`Đã tặng gói ${result.plan} cho user #${userId}`);
      await queryClient.invalidateQueries();
      await Promise.all([
        refetch(),
        fetchAdminUserEntitlements(token, userId).then(setEntitlements),
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể tặng gói");
    } finally {
      setAdminActionLoading(false);
    }
  }

  async function handleCancelSubscription() {
    if (!token || userId === "") return;
    if (!window.confirm(`Hủy gói subscription của user #${userId} ngay?`))
      return;
    setAdminActionLoading(true);
    setError("");
    setMessage("");
    try {
      await adminCancelSubscription(token, userId);
      setMessage(`Đã hủy gói subscription của user #${userId}`);
      await queryClient.invalidateQueries();
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể hủy gói");
    } finally {
      setAdminActionLoading(false);
    }
  }

  async function handleGrantProduct() {
    if (!token || userId === "" || grantProductId === "") return;
    setAdminActionLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await adminGrantProduct(token, userId, grantProductId);
      setMessage(`Đã tặng ${result.title} cho user #${userId}`);
      setEntitlements(await fetchAdminUserEntitlements(token, userId));
      await queryClient.invalidateQueries();
      await refetch();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Không thể tặng khóa học/sách"
      );
    } finally {
      setAdminActionLoading(false);
    }
  }

  async function handleRevokeProduct(product: AdminUserEntitlement) {
    if (!token || userId === "") return;
    if (
      !window.confirm(
        `Thu hồi quyền truy cập "${product.title}" của user #${userId}?`
      )
    )
      return;
    setAdminActionLoading(true);
    setError("");
    setMessage("");
    try {
      await adminRevokeProduct(token, userId, product.productId);
      setMessage(`Đã thu hồi ${product.title}`);
      setEntitlements(await fetchAdminUserEntitlements(token, userId));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Không thể thu hồi quyền"
      );
    } finally {
      setAdminActionLoading(false);
    }
  }

  async function handleRefund(payment: AdminPaymentRecord) {
    if (!token) return;
    const ok = window.confirm(
      `Hoàn tiền giao dịch #${payment.id} (${formatMoney(
        payment.amountCents,
        payment.currency
      )}) cho ${payment.user.email}?`
    );
    if (!ok) return;
    const reason = window.prompt("Lý do hoàn tiền (tuỳ chọn):") ?? undefined;
    const partial = window.prompt("Hoàn một phần (cent, để trống = toàn bộ):");
    const amountCents = partial?.trim() ? Number(partial) : undefined;

    setRefundingId(payment.id);
    setError("");
    setMessage("");
    try {
      const result = await adminRefundPayment(token, payment.id, {
        reason,
        amountCents: amountCents && amountCents > 0 ? amountCents : undefined,
      });
      setMessage(result.message);
      await queryClient.invalidateQueries({ queryKey: ["admin", "payments"] });
      await refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Hoàn tiền thất bại");
    } finally {
      setRefundingId(null);
    }
  }

  return (
    <div className="admin-dashboard admin-dashboard--wide">
      <header className="admin-topbar admin-topbar--payments">
        <div className="admin-topbar--payments-title">
          <div className="admin-topbar--payments-title-line">
            <h1>Thanh toán & hoàn tiền</h1>
            <p className="admin-topbar--payments-breadcrumb">
              <Link href="/admin">Dashboard</Link>
              <span> / </span>
              <span>Thanh toán & hoàn tiền</span>
            </p>
          </div>
          <p className="admin-topbar--payments-subtitle">
            Xem lịch sử theo user, quản lý hoàn tiền và cấp quyền
          </p>
        </div>
        <div className="admin-topbar-actions">
          <Link href="/admin/messages" className="btn btn-outline">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v7a2.5 2.5 0 0 1-2.5 2.5H9l-5 4v-13Z" />
              <path d="M8 8h8M8 11h5" />
            </svg>
            <span>Tin nhắn</span>
          </Link>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void refetch()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 11a8 8 0 1 0-2.34 5.66" />
              <path d="M20 4v7h-7" />
            </svg>
            <span>{isFetching ? "Đang tải..." : "Làm mới"}</span>
          </button>
          <Link href="/" className="btn btn-primary">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16M3 9h6M12 9h6M12 13h6" />
            </svg>
            <span>App học</span>
          </Link>
          <div className="admin-account-menu">
            <button
              type="button"
              className="admin-account-button"
              aria-label="Tài khoản"
              aria-expanded={accountMenuOpen}
              onClick={() => setAccountMenuOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="8" r="3" />
                <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
              </svg>
              <svg className="admin-account-chevron" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m8 10 4 4 4-4" />
              </svg>
            </button>
            {accountMenuOpen && (
              <div className="admin-account-popover">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    void logout();
                  }}
                >
                  Đăng xuất
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <section className="glass-panel admin-payment-card admin-payment-card--filter">
        <div className="admin-payment-card__heading">
          <span>Bộ lọc</span>
        </div>
        <div className="admin-payment-card__controls admin-payment-card__controls--filter">
          <label>
            User
            <select
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value ? Number(e.target.value) : "");
                setPage(1);
              }}
            >
              <option value="">Tất cả users</option>
              {users?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name ? `${u.name} · ` : ""}
                  {u.email}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trạng thái
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as "" | PaymentStatus);
                setPage(1);
              }}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ngày
            <div className="admin-payment-date-range">
              <input
                type="date"
                aria-label="Từ ngày"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setPage(1);
                }}
              />
              <span>–</span>
              <input
                type="date"
                aria-label="Đến ngày"
                min={dateFrom || undefined}
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </label>
        </div>
        <div className="admin-payment-card__summary">
          <button type="button" className="admin-payment-summary-button">
            {data ? `${data.total} giao dịch` : "—"}
          </button>
          <button
            type="button"
            className="admin-payment-summary-button"
            title="Tổng tiền đã hoàn"
          >
            Hoàn tiền: {formatRefundTotal(data?.items)}
          </button>
        </div>
      </section>

      <div className="admin-payment-management-grid">
      <section className="glass-panel admin-payment-card admin-payment-card--management">
        <div className="admin-payment-card__heading">
          <span>Subscription</span>
          <strong>Tặng / hủy gói</strong>
          <p>
            {userId === ""
              ? "Chọn user ở bộ lọc để xem và quản lý gói."
              : `Gói hiện tại: ${selectedSubscriptionLabel}`}
          </p>
        </div>
        <div className="admin-payment-card__controls">
          <label>
            Gói
            <select
              value={grantPlan}
              onChange={(event) =>
                setGrantPlan(
                  event.target.value as "BASIC" | "PRO" | "PRO_ANNUAL"
                )
              }
              disabled={userId === "" || adminActionLoading}
            >
              {plans.map((plan) => (
                <option key={plan.plan} value={plan.plan}>
                  {plan.displayName}
                </option>
              ))}
            </select>
          </label>
          <div className="admin-payment-card__actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={userId === "" || adminActionLoading}
              onClick={() => void handleGrantSubscription()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3v18M3 12h18" />
              </svg>
              <span>Tặng gói</span>
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={userId === "" || adminActionLoading}
              onClick={() => void handleCancelSubscription()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
              </svg>
              <span>Hủy gói</span>
            </button>
          </div>
        </div>
      </section>

      <section className="glass-panel admin-payment-card admin-payment-card--management">
        <div className="admin-payment-card__heading">
          <span>Quyền truy cập</span>
          <strong>Khóa học / sách</strong>
          <p>Quyền được cấp trực tiếp, không tạo thanh toán Stripe.</p>
        </div>
        <div className="admin-payment-card__controls">
          <label>
            Sản phẩm
            <select
              value={grantProductId}
              onChange={(event) =>
                setGrantProductId(
                  event.target.value ? Number(event.target.value) : ""
                )
              }
              disabled={userId === "" || adminActionLoading}
            >
              <option value="">Chọn khóa học/sách</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.kind === "EBOOK" ? "Sách — " : "Khóa học — "}
                  {product.title}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={
              userId === "" || grantProductId === "" || adminActionLoading
            }
            onClick={() => void handleGrantProduct()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v18M3 12h18" />
            </svg>
            <span>Tặng quyền</span>
          </button>
        </div>
        {userId !== "" && entitlements.length > 0 && (
          <div className="admin-payment-card__entitlements">
            {entitlements
              .filter((item) => item.revokedAt === null)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={adminActionLoading}
                  onClick={() => void handleRevokeProduct(item)}
                >
                  Thu hồi: {item.title}
                </button>
              ))}
          </div>
        )}
      </section>
      </div>

      {error && <div className="admin-alert admin-alert--error">{error}</div>}
      {message && (
        <div className="admin-alert admin-alert--success">{message}</div>
      )}

      {isLoading ? (
        <div className="empty-state glass-panel">
          <p>Đang tải lịch sử thanh toán...</p>
        </div>
      ) : isError ? (
        <div className="empty-state glass-panel">
          <p>Không tải được dữ liệu. Kiểm tra quyền admin.</p>
        </div>
      ) : (
        <section className="glass-panel admin-recent">
          <div className="admin-recent-header">
            <h2>Lịch sử giao dịch</h2>
            <div className="admin-recent-tabs" aria-label="Lọc trạng thái thanh toán">
              {STATUS_OPTIONS.map((option) => (
                <button
                  key={option.value || "all"}
                  type="button"
                  className={status === option.value ? "active" : ""}
                  onClick={() => {
                    setStatus(option.value);
                    setPage(1);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table admin-table--payments">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>User</th>
                  <th>Mô tả</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Hoàn tiền</th>
                  <th>Ngày</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data?.items.length === 0 && (
                  <tr>
                    <td colSpan={8} className="admin-table-empty">
                      Chưa có giao dịch phù hợp bộ lọc.
                    </td>
                  </tr>
                )}
                {data?.items.map((p) => (
                  <tr key={p.id}>
                    <td>#{p.id}</td>
                    <td>
                      <div className="admin-user-cell">
                        <strong>{p.user.name ?? "—"}</strong>
                        <span>{p.user.email}</span>
                      </div>
                    </td>
                    <td>{paymentDescription(p)}</td>
                    <td>{formatMoney(p.amountCents, p.currency)}</td>
                    <td>
                      <span
                        className={`admin-status admin-status--${p.status.toLowerCase()}`}
                      >
                        {statusLabel(p.status)}
                      </span>
                    </td>
                    <td>
                      {p.refundAmountCents != null ? (
                        <div className="admin-refund-cell">
                          <span>
                            {formatMoney(p.refundAmountCents, p.currency)}
                          </span>
                          {p.refundedAt && (
                            <span>{formatDate(p.refundedAt)}</span>
                          )}
                          {p.refundReason && (
                            <span className="admin-refund-reason">
                              {p.refundReason}
                            </span>
                          )}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{formatDate(p.createdAt)}</td>
                    <td>
                      {p.status === "SUCCEEDED" && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={refundingId === p.id}
                          onClick={() => void handleRefund(p)}
                        >
                          {refundingId === p.id ? "..." : "Hoàn tiền"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="admin-pagination">
              <button
                type="button"
                className="btn btn-outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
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
                onClick={() => setPage((p) => p + 1)}
              >
                Sau →
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
