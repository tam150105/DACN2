import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  CreditCard,
  Lock,
  MagnifyingGlass,
  Money,
  Package,
  Prohibit,
  Truck,
  UserCheck,
  Users,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import { PAYMENT_METHOD_LABELS } from '../../services/orderApi';
import {
  AdminOrdersResponseDto,
  AdminUserRowDto,
  fetchAdminOrders,
  fetchAdminUsers,
  REASON_CODE_LABELS_VI,
  REASON_CODES,
  ReasonCode,
  updateAdminUserStatus,
} from '../../services/adminApi';

const ORDER_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  PENDING_CONFIRM: { label: 'Chờ xác nhận', cls: 'is-warn' },
  CONFIRMED: { label: 'Đang chuẩn bị', cls: 'is-indigo' },
  SHIPPING: { label: 'Đang giao hàng', cls: 'is-indigo' },
  COMPLETED: { label: 'Hoàn tất', cls: 'is-ok' },
  CANCELLED: { label: 'Đã hủy', cls: 'is-danger' },
};

/* ============================================================================
   5. PLATFORM ORDERS MONITORING TAB (READ-ONLY PER PB-11)
   ============================================================================ */
export function AdminOrdersTab({ token }: { token: string }) {
  const [data, setData] = useState<AdminOrdersResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOrders(token, {
        status: statusFilter,
        paymentMethod: paymentFilter,
        q: query.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách đơn hàng toàn sàn.');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, paymentFilter, query]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(t);
  }, [load]);

  const summary = data?.summary;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && (
        <div className="adm-alert is-err" role="alert">
          <span>{error}</span>
        </div>
      )}

      {summary && (
        <div className="adm-kpi-grid">
          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Package size={15} weight="duotone" color="var(--adm-plum)" />
              <span>Tổng đơn toàn sàn</span>
            </span>
            <strong className="adm-kpi-value">{summary.totalOrders}</strong>
            <span className="adm-kpi-meta">
              Hoàn tất: {summary.completedCount} · Đã hủy: {summary.cancelledCount}
            </span>
          </div>
          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Money size={15} weight="duotone" color="var(--adm-plum)" />
              <span>Tổng GMV (đơn không hủy)</span>
            </span>
            <strong className="adm-kpi-value" style={{ fontSize: 22 }}>
              {formatVnd(summary.gmvVnd)}
            </strong>
            <span className="adm-kpi-meta">Gồm tiền hàng + phí vận chuyển sau voucher</span>
          </div>
          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Truck size={15} weight="duotone" color="#2563eb" />
              <span>Đang xử lý &amp; Giao</span>
            </span>
            <strong className="adm-kpi-value">
              {summary.pendingCount + summary.shippingCount}
            </strong>
            <span className="adm-kpi-meta">
              Chờ xác nhận: {summary.pendingCount} · Đang giao: {summary.shippingCount}
            </span>
          </div>
          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <CreditCard size={15} weight="duotone" color="#059669" />
              <span>Kênh thanh toán</span>
            </span>
            <strong className="adm-kpi-value">
              {summary.codCount} / {summary.vnpayCount}
            </strong>
            <span className="adm-kpi-meta">COD / Thanh toán VNPay</span>
          </div>
        </div>
      )}

      <div className="adm-card" style={{ gap: 14 }}>
        <div className="adm-toolbar">
          <div className="adm-toolbar-filters">
            <div style={{ position: 'relative', minWidth: 230, flex: '1 1 240px', maxWidth: 360 }}>
              <MagnifyingGlass
                size={15}
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--adm-muted)' }}
              />
              <input
                type="search"
                className="adm-input"
                style={{ width: '100%', paddingLeft: 34 }}
                placeholder="Tìm mã đơn hàng, gian hàng, tỉnh giao..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <select className="adm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">Mọi trạng thái</option>
              <option value="PENDING_CONFIRM">Chờ xác nhận</option>
              <option value="CONFIRMED">Đang chuẩn bị</option>
              <option value="SHIPPING">Đang giao hàng</option>
              <option value="COMPLETED">Hoàn tất</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>

            <select className="adm-select" value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
              <option value="ALL">Mọi thanh toán</option>
              <option value="COD">COD</option>
              <option value="VNPAY_SANDBOX">VNPay</option>
              <option value="SEPAY_SANDBOX">SePay</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="adm-pill is-ok">
              <Lock size={12} weight="fill" /> Chế độ chỉ xem
            </span>
            <button type="button" className="adm-btn adm-btn-sm" onClick={() => void load()} disabled={loading}>
              <ArrowClockwise size={14} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <div className="adm-table-wrap">
          <table className="adm-data-table">
            <thead>
              <tr>
                <th>Mã đơn &amp; Thời gian</th>
                <th>Gian hàng</th>
                <th>Sản phẩm</th>
                <th>Khu vực giao</th>
                <th>Thanh toán</th>
                <th>Tổng thanh toán</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                    Đang tải đơn hàng toàn sàn...
                  </td>
                </tr>
              ) : (data?.items.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                    Không có đơn hàng nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                data!.items.slice(0, 60).map((ord) => {
                  const st = ORDER_STATUS_LABELS[ord.orderStatus] ?? { label: ord.orderStatus, cls: '' };
                  return (
                    <tr key={ord.id}>
                      <td>
                        <strong style={{ fontFamily: 'monospace', fontSize: 12.5 }}>{ord.orderCode}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                          {ord.createdAt ? new Date(ord.createdAt).toLocaleString('vi-VN') : '—'}
                        </div>
                      </td>
                      <td>
                        <strong style={{ fontSize: 13 }}>{ord.shopName}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                          {ord.shippingChannel === 'EXPRESS_2H' ? 'Hỏa tốc 2h' : 'Tiêu chuẩn'}
                        </div>
                      </td>
                      <td>
                        <div style={{ maxWidth: 230, fontSize: 12.5, fontWeight: 600 }}>
                          {ord.firstProductName}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                          Tổng {ord.itemCount} sản phẩm
                        </div>
                      </td>
                      <td>
                        <div>{ord.destinationProvince}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>Người nhận: {ord.buyerAlias}</div>
                      </td>
                      <td>
                        <span className="adm-pill">{ord.paymentMethod === 'COD' ? 'COD' : PAYMENT_METHOD_LABELS[ord.paymentMethod]}</span>
                        <div style={{ fontSize: 11, color: 'var(--adm-muted)', marginTop: 3 }}>
                          {ord.paymentStatus}
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: 'var(--adm-plum)' }}>{formatVnd(ord.grandTotal)}</strong>
                        {ord.voucherDiscount > 0 && (
                          <div style={{ fontSize: 11, color: '#059669' }}>
                            Voucher -{formatVnd(ord.voucherDiscount)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`adm-pill ${st.cls}`}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   6. USER MANAGEMENT TAB (MASKED PII + BAN/UNBAN WITH AUDIT LOG)
   ============================================================================ */
export function AdminUsersTab({
  token,
  currentAdminId,
  onMutated,
}: {
  token: string;
  currentAdminId: string;
  onMutated: () => void;
}) {
  const [rows, setRows] = useState<AdminUserRowDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [modalTarget, setModalTarget] = useState<{
    user: AdminUserRowDto;
    nextStatus: 'ACTIVE' | 'BANNED';
  } | null>(null);
  const [reasonCode, setReasonCode] = useState<ReasonCode>('POLICY_VIOLATION');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminUsers(token, {
        role: roleFilter,
        status: statusFilter,
        q: query.trim() || undefined,
      });
      setRows(data);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được danh sách người dùng.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, roleFilter, statusFilter, query]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(t);
  }, [load]);

  async function handleConfirmStatus() {
    if (!modalTarget) return;
    setBusyId(modalTarget.user.id);
    setNotice(null);
    try {
      await updateAdminUserStatus(token, modalTarget.user.id, {
        status: modalTarget.nextStatus,
        reasonCode,
      });
      setNotice({
        type: 'ok',
        text:
          modalTarget.nextStatus === 'BANNED'
            ? `Đã khóa tài khoản ${modalTarget.user.fullName} (chặn đăng nhập ngay & đã lưu nhật ký).`
            : `Đã mở khóa tài khoản ${modalTarget.user.fullName} (đã lưu nhật ký).`,
      });
      setModalTarget(null);
      await load();
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không cập nhật được trạng thái tài khoản.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {notice && (
        <div className={`adm-alert ${notice.type === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {notice.type === 'ok' ? <CheckCircle size={18} weight="fill" /> : <WarningCircle size={18} weight="fill" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setNotice(null)}>
            Đóng
          </button>
        </div>
      )}

      <div className="adm-card" style={{ gap: 14 }}>
        <div className="adm-toolbar">
          <div className="adm-toolbar-filters">
            <div style={{ position: 'relative', minWidth: 230, flex: '1 1 240px', maxWidth: 360 }}>
              <MagnifyingGlass
                size={15}
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--adm-muted)' }}
              />
              <input
                type="search"
                className="adm-input"
                style={{ width: '100%', paddingLeft: 34 }}
                placeholder="Tìm họ tên, email ẩn, tên gian hàng..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="adm-subtabs">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'BUYER', label: 'Người mua' },
                { key: 'SELLER', label: 'Chủ shop' },
                { key: 'ADMIN', label: 'Admin' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`adm-subtab ${roleFilter === t.key ? 'is-active' : ''}`}
                  onClick={() => setRoleFilter(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <select className="adm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">Mọi trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="BANNED">Đang bị khóa</option>
            </select>
          </div>

          <button type="button" className="adm-btn adm-btn-sm" onClick={() => void load()} disabled={loading}>
            <ArrowClockwise size={14} />
            <span>Tải lại ({rows.length})</span>
          </button>
        </div>

        <div className="adm-table-wrap">
          <table className="adm-data-table">
            <thead>
              <tr>
                <th>Tài khoản (đã che PII nhạy cảm)</th>
                <th>Vai trò</th>
                <th>Gian hàng / Hoạt động</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                    Đang tải danh sách người dùng...
                  </td>
                </tr>
              ) : (
                rows.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  const isAdmin = u.role === 'ADMIN';
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="adm-entity-cell">
                          <span className="adm-thumb-fallback">
                            <Users size={18} weight="duotone" />
                          </span>
                          <div>
                            <strong style={{ fontSize: 13.5 }}>
                              {u.fullName} {isSelf ? '(Bạn)' : ''}
                            </strong>
                            <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                              {u.emailMasked} {u.phoneMasked ? `· ${u.phoneMasked}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`adm-pill ${
                            u.role === 'ADMIN' ? 'is-danger' : u.role === 'SELLER' ? 'is-indigo' : ''
                          }`}
                        >
                          {u.role === 'ADMIN' ? 'Quản trị viên' : u.role === 'SELLER' ? 'Chủ shop' : 'Người mua'}
                        </span>
                      </td>
                      <td>
                        {u.shopName ? (
                          <div>
                            Shop: <strong>{u.shopName}</strong>
                          </div>
                        ) : (
                          <div>
                            <strong>{u.orderCount}</strong> đơn · Chi tiêu {formatVnd(u.totalSpentVnd)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`adm-pill ${u.status === 'BANNED' ? 'is-danger' : 'is-ok'}`}>
                          {u.status === 'BANNED' ? 'Đang bị khóa (BANNED)' : 'Đang hoạt động'}
                        </span>
                      </td>
                      <td>
                        {isAdmin ? (
                          <span style={{ fontSize: 12, color: 'var(--adm-muted)' }}>Được bảo vệ RBAC</span>
                        ) : u.status === 'BANNED' ? (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-plum"
                            disabled={busyId === u.id}
                            onClick={() => {
                              setReasonCode('ISSUE_RESOLVED');
                              setModalTarget({ user: u, nextStatus: 'ACTIVE' });
                            }}
                          >
                            <UserCheck size={14} />
                            <span>Mở khóa</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm"
                            style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                            disabled={busyId === u.id}
                            onClick={() => {
                              setReasonCode('POLICY_VIOLATION');
                              setModalTarget({ user: u, nextStatus: 'BANNED' });
                            }}
                          >
                            <Prohibit size={14} />
                            <span>Khóa tài khoản</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalTarget && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="adm-modal-card">
            <h3>
              {modalTarget.nextStatus === 'BANNED'
                ? `Khóa tài khoản ${modalTarget.user.fullName}`
                : `Mở khóa tài khoản ${modalTarget.user.fullName}`}
            </h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--adm-muted)' }}>
              {modalTarget.nextStatus === 'BANNED'
                ? 'Tài khoản sẽ bị chặn đăng nhập ngay lập tức (HTTP 403) và hành động được lưu vào Nhật ký Kiểm toán.'
                : 'Khôi phục quyền đăng nhập bình thường cho tài khoản này.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor="user-status-reason" style={{ fontSize: 12, fontWeight: 700 }}>
                Mã lý do (bắt buộc)
              </label>
              <select
                id="user-status-reason"
                className="adm-select"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value as ReasonCode)}
              >
                {REASON_CODES.map((code) => (
                  <option key={code} value={code}>
                    {REASON_CODE_LABELS_VI[code]} ({code})
                  </option>
                ))}
              </select>
            </div>
            <div className="adm-modal-actions">
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setModalTarget(null)}>
                Hủy
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-sm adm-btn-plum"
                disabled={busyId !== null}
                onClick={() => void handleConfirmStatus()}
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
