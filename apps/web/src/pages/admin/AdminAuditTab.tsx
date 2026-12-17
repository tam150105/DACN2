import { useMemo, useState } from 'react';
import { ArrowRight, ClockCounterClockwise, Lock } from '@phosphor-icons/react';
import {
  ACTION_LABELS_VI,
  AUDIT_TARGET_TYPES,
  AuditAction,
  AuditEventDto,
  AuditTargetType,
  REASON_CODE_LABELS_VI,
  TARGET_TYPE_LABELS_VI,
} from '../../services/adminApi';

interface AdminAuditTabProps {
  events: AuditEventDto[];
  loading: boolean;
  onOpenCaseDetail: (caseId: string) => void;
}

type TimeRangeFilter = 'ALL' | '24H' | '7D' | '14D' | 'CUSTOM';

const ALL_AUDIT_ACTIONS: AuditAction[] = [
  'OPEN_CASE',
  'WARN',
  'RESTRICT',
  'RESTORE_SALE',
  'CLEAR_FLAG',
  'HIDE_REVIEW',
  'RESTORE_REVIEW',
  'UPDATE_SHOP_BADGE',
  'BAN_USER',
  'UNBAN_USER',
  'UPDATE_CATEGORY',
  'UPDATE_CAMPAIGN_BANNER',
  'UPDATE_COMMISSION',
];

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminAuditTab({
  events,
  loading,
  onOpenCaseDetail,
}: AdminAuditTabProps) {
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditAction>('ALL');
  const [targetTypeFilter, setTargetTypeFilter] = useState<'ALL' | AuditTargetType>(
    'ALL',
  );
  const [query, setQuery] = useState('');

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const q = query.trim().toLowerCase();

    return events.filter((ev) => {
      if (actionFilter !== 'ALL' && ev.action !== actionFilter) return false;
      if (targetTypeFilter !== 'ALL' && ev.targetType !== targetTypeFilter) {
        return false;
      }

      const occurredMs = Date.parse(ev.occurredAt);
      if (!Number.isNaN(occurredMs)) {
        if (timeRange === '24H' && now - occurredMs > 86400000) return false;
        if (timeRange === '7D' && now - occurredMs > 7 * 86400000) return false;
        if (timeRange === '14D' && now - occurredMs > 14 * 86400000) return false;
        if (timeRange === 'CUSTOM') {
          if (fromDate) {
            const fromMs = Date.parse(`${fromDate}T00:00:00`);
            if (!Number.isNaN(fromMs) && occurredMs < fromMs) return false;
          }
          if (toDate) {
            const toMs = Date.parse(`${toDate}T23:59:59.999`);
            if (!Number.isNaN(toMs) && occurredMs > toMs) return false;
          }
        }
      }

      if (!q) return true;
      return (
        ev.caseId.toLowerCase().includes(q) ||
        ev.targetId.toLowerCase().includes(q) ||
        (ev.targetName ?? '').toLowerCase().includes(q) ||
        (ev.shopName ?? '').toLowerCase().includes(q) ||
        ev.actorId.toLowerCase().includes(q) ||
        ev.reasonCode.toLowerCase().includes(q)
      );
    });
  }, [events, timeRange, fromDate, toDate, actionFilter, targetTypeFilter, query]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="adm-card">
        <div className="adm-card-head">
          <div>
            <h2>Nhật ký Hoạt động Hệ thống</h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--ink-muted)' }}>
              Chỉ ghi thêm khi có quyết định từ máy chủ, không có thao tác sửa hoặc
              xóa nhật ký. Đã ẩn dữ liệu định danh người mua.
            </p>
          </div>
          <span className="adm-pill is-ok">
            <Lock size={12} weight="fill" />
            <span>Chế độ chỉ đọc ({filteredEvents.length} sự kiện)</span>
          </span>
        </div>

        <div className="adm-audit-filters">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label htmlFor="audit-time-filter" style={{ fontSize: 11.5, fontWeight: 700 }}>
              Khoảng thời gian
            </label>
            <select
              id="audit-time-filter"
              className="adm-select"
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as TimeRangeFilter)}
            >
              <option value="ALL">Toàn bộ thời gian</option>
              <option value="24H">24 giờ qua</option>
              <option value="7D">7 ngày qua</option>
              <option value="14D">14 ngày qua</option>
              <option value="CUSTOM">Từ ngày — Đến ngày</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label htmlFor="audit-action-filter" style={{ fontSize: 11.5, fontWeight: 700 }}>
              Hành động
            </label>
            <select
              id="audit-action-filter"
              className="adm-select"
              value={actionFilter}
              onChange={(e) =>
                setActionFilter(e.target.value as 'ALL' | AuditAction)
              }
            >
              <option value="ALL">Tất cả hành động</option>
              {ALL_AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABELS_VI[a]} ({a})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label htmlFor="audit-target-filter" style={{ fontSize: 11.5, fontWeight: 700 }}>
              Đối tượng
            </label>
            <select
              id="audit-target-filter"
              className="adm-select"
              value={targetTypeFilter}
              onChange={(e) =>
                setTargetTypeFilter(e.target.value as 'ALL' | AuditTargetType)
              }
            >
              <option value="ALL">Tất cả đối tượng</option>
              {AUDIT_TARGET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TARGET_TYPE_LABELS_VI[t]}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: 'span 2' }}>
            <label htmlFor="audit-search-input" style={{ fontSize: 11.5, fontWeight: 700 }}>
              Tìm theo hồ sơ / đối tượng / Admin ID
            </label>
            <input
              id="audit-search-input"
              type="search"
              className="adm-input"
              placeholder="Nhập caseId, targetId hoặc actorId..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {timeRange === 'CUSTOM' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              type="date"
              aria-label="Từ ngày"
              className="adm-input"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <input
              type="date"
              aria-label="Đến ngày"
              className="adm-input"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        )}
      </section>

      {loading && events.length === 0 ? (
        <div className="adm-card">
          <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
            Đang tải nhật ký kiểm toán...
          </p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="adm-card">
          <div className="adm-empty-state">
            <ClockCounterClockwise size={26} weight="duotone" />
            <strong>Chưa có sự kiện audit nào khớp bộ lọc</strong>
            <p>Thử mở rộng khoảng thời gian hoặc bỏ bớt bộ lọc hành động.</p>
          </div>
        </div>
      ) : (
        <div className="adm-audit-list">
          {filteredEvents.map((ev) => (
            <article key={ev.id} className="adm-audit-row">
              <div className="adm-top3-top">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span
                    className={`adm-pill ${
                      ev.action === 'RESTRICT' || ev.action === 'HIDE_REVIEW'
                        ? 'is-danger'
                        : ev.action === 'RESTORE_SALE' ||
                            ev.action === 'RESTORE_REVIEW' ||
                            ev.action === 'CLEAR_FLAG'
                          ? 'is-ok'
                          : 'is-warn'
                    }`}
                  >
                    {ACTION_LABELS_VI[ev.action] ?? ev.action}
                  </span>
                  <span className="adm-pill is-indigo">
                    {TARGET_TYPE_LABELS_VI[ev.targetType]}
                  </span>
                  <span className="adm-pill">
                    {REASON_CODE_LABELS_VI[ev.reasonCode] ?? ev.reasonCode}
                  </span>
                </div>
                <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  {formatDateTime(ev.occurredAt)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5 }}>
                <div>
                  <strong>{ev.targetName || ev.targetId}</strong>
                  {ev.shopName && ev.targetType === 'PRODUCT' ? ` (${ev.shopName})` : ''} ·
                  Admin: <code className="adm-code">{ev.actorId}</code> ·
                  ID: <code className="adm-code">{ev.targetId.slice(0, 12)}</code>
                </div>
                {!ev.caseId.includes(':') && (
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm"
                    onClick={() => onOpenCaseDetail(ev.caseId)}
                  >
                    <span>Xem hồ sơ</span>
                    <ArrowRight size={13} weight="bold" />
                  </button>
                )}
              </div>

              <div className="adm-diff-grid">
                <div>
                  <strong style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    TRẠNG THÁI TRƯỚC (BEFORE)
                  </strong>
                  <pre className="adm-json-pre">
                    {JSON.stringify(ev.before ?? {}, null, 2)}
                  </pre>
                </div>
                <div>
                  <strong style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    TRẠNG THÁI SAU (AFTER)
                  </strong>
                  <pre className="adm-json-pre">
                    {JSON.stringify(ev.after ?? {}, null, 2)}
                  </pre>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
