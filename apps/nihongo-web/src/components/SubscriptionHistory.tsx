import type {
  SubscriptionHistoryEvent,
  SubscriptionPlan,
  SubscriptionStatus,
} from '@/types/api';
import './SubscriptionHistory.css';

const PLAN_LABELS: Record<SubscriptionPlan, string> = {
  FREE: 'Free',
  BASIC: 'Basic',
  PRO: 'Pro',
  PRO_ANNUAL: 'Pro Annual',
};

const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  PAST_DUE: 'Chờ thanh toán',
  CANCELED: 'Đã hủy',
  TRIALING: 'Dùng thử',
  PAUSED: 'Tạm dừng',
};

function eventLabel(event: SubscriptionHistoryEvent): string {
  switch (event.eventType) {
    case 'BASELINE':
      return 'Ghi nhận trạng thái hiện tại';
    case 'STARTED':
      return event.toStatus === 'TRIALING' ? 'Bắt đầu dùng thử' : 'Đăng ký gói';
    case 'PLAN_CHANGED':
      return 'Đổi gói';
    case 'CANCEL_SCHEDULED':
      return 'Đã lên lịch hủy';
    case 'CANCEL_UNSCHEDULED':
      return 'Đã tiếp tục gói';
    case 'CANCELED':
      return 'Đã hủy gói';
    case 'STATUS_CHANGED':
      return 'Thay đổi trạng thái';
  }
}

function eventDetails(event: SubscriptionHistoryEvent): string {
  const plan = event.toPlan ? PLAN_LABELS[event.toPlan] : null;
  switch (event.eventType) {
    case 'BASELINE':
      return [
        plan,
        event.toStatus ? STATUS_LABELS[event.toStatus] : null,
        event.cancelAtPeriodEnd ? 'Sẽ hủy cuối kỳ' : null,
      ]
        .filter(Boolean)
        .join(' · ');
    case 'STARTED':
      return plan ?? '—';
    case 'PLAN_CHANGED':
      return `${event.fromPlan ? PLAN_LABELS[event.fromPlan] : '—'} → ${
        plan ?? '—'
      }`;
    case 'CANCEL_SCHEDULED':
      return `${plan ?? 'Gói hiện tại'} · kết thúc vào cuối kỳ`;
    case 'CANCEL_UNSCHEDULED':
      return `${plan ?? 'Gói hiện tại'} · lịch hủy đã được gỡ`;
    case 'CANCELED':
      return `${plan ?? 'Gói hiện tại'}${
        event.fromStatus ? ` · ${STATUS_LABELS[event.fromStatus]}` : ''
      }`;
    case 'STATUS_CHANGED':
      return `${event.fromStatus ? STATUS_LABELS[event.fromStatus] : '—'} → ${
        event.toStatus ? STATUS_LABELS[event.toStatus] : '—'
      }`;
  }
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

type SubscriptionHistoryProps = {
  events: SubscriptionHistoryEvent[];
  loading?: boolean;
  showUser?: boolean;
  title?: string;
};

export default function SubscriptionHistory({
  events,
  loading = false,
  showUser = false,
  title = 'Lịch sử gói',
}: SubscriptionHistoryProps) {
  return (
    <section className="subscription-history glass-panel">
      <header className="subscription-history__header">
        <div>
          <h2>{title}</h2>
          <p>
            Thay đổi gói và trạng thái subscription; giao dịch đã thu nằm trong
            lịch sử thanh toán.
          </p>
        </div>
      </header>
      {loading ? (
        <p className="subscription-history__empty">Đang tải lịch sử gói...</p>
      ) : events.length === 0 ? (
        <p className="subscription-history__empty">Chưa có thay đổi gói nào.</p>
      ) : (
        <div className="subscription-history__table-wrap">
          <table className="subscription-history__table">
            <thead>
              <tr>
                {showUser && <th>User</th>}
                <th>Sự kiện</th>
                <th>Chi tiết</th>
                <th>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  {showUser && (
                    <td>
                      <strong>{event.user?.name ?? '—'}</strong>
                      <span>
                        {event.user?.email ?? `User #${event.userId}`}
                      </span>
                    </td>
                  )}
                  <td>{eventLabel(event)}</td>
                  <td>{eventDetails(event)}</td>
                  <td>{formatDate(event.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
