import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Crown,
  MagnifyingGlass,
  Prohibit,
  ShieldWarning,
  Star,
  Storefront,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  AdminShopRowDto,
  fetchAdminShops,
  moderateAdminShopQuick,
  REASON_CODE_LABELS_VI,
  REASON_CODES,
  ReasonCode,
  SHOP_BADGE_LABELS_VI,
  SHOP_BADGES,
  ShopBadgeType,
  updateAdminShopBadge,
} from '../../services/adminApi';

interface AdminShopsTabProps {
  token: string;
  onMutated: () => void;
}

export function AdminShopsTab({ token, onMutated }: AdminShopsTabProps) {
  const [rows, setRows] = useState<AdminShopRowDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalTarget, setModalTarget] = useState<{
    shop: AdminShopRowDto;
    action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE';
  } | null>(null);
  const [reasonCode, setReasonCode] = useState<ReasonCode>('POLICY_VIOLATION');

  const loadShops = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminShops(token, {
        q: query.trim() || undefined,
        status: statusFilter,
      });
      setRows(data);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được danh sách gian hàng.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, query, statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadShops(), 180);
    return () => window.clearTimeout(t);
  }, [loadShops]);

  async function handleBadgeChange(shop: AdminShopRowDto, badge: ShopBadgeType) {
    setBusyId(shop.id);
    setNotice(null);
    try {
      await updateAdminShopBadge(token, shop.id, badge);
      setNotice({
        type: 'ok',
        text: `Đã cập nhật huy hiệu "${SHOP_BADGE_LABELS_VI[badge]}" cho ${shop.name}.`,
      });
      await loadShops();
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không cập nhật được huy hiệu gian hàng.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmModeration() {
    if (!modalTarget) return;
    setBusyId(modalTarget.shop.id);
    setNotice(null);
    try {
      await moderateAdminShopQuick(token, modalTarget.shop.id, {
        action: modalTarget.action,
        reasonCode,
      });
      const actionText =
        modalTarget.action === 'WARN'
          ? 'Đã gửi nhắc nhở tới chủ shop'
          : modalTarget.action === 'RESTRICT'
            ? 'Đã tạm khóa gian hàng khỏi sàn và chặn đơn mới'
            : 'Đã mở khóa bán lại cho gian hàng';
      setNotice({
        type: 'ok',
        text: `${actionText} (${modalTarget.shop.name}) và ghi Nhật ký Kiểm toán.`,
      });
      setModalTarget(null);
      await loadShops();
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Thao tác kiểm duyệt thất bại.',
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
            {notice.type === 'ok' ? (
              <CheckCircle size={18} weight="fill" />
            ) : (
              <WarningCircle size={18} weight="fill" />
            )}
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
            <div style={{ position: 'relative', minWidth: 250, flex: '1 1 260px', maxWidth: 380 }}>
              <MagnifyingGlass
                size={15}
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--adm-muted)' }}
              />
              <input
                type="search"
                className="adm-input"
                style={{ width: '100%', paddingLeft: 34 }}
                placeholder="Tìm tên gian hàng, chủ shop..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="adm-subtabs" role="tablist" aria-label="Lọc trạng thái gian hàng">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'ACTIVE', label: 'Đang hoạt động' },
                { key: 'MALL', label: 'Shop Mall' },
                { key: 'PREFERRED', label: 'Yêu thích' },
                { key: 'RESTRICTED', label: 'Đang bị khóa' },
                { key: 'FLAGGED', label: 'Có cảnh báo' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`adm-subtab ${statusFilter === tab.key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="adm-btn adm-btn-sm" onClick={() => void loadShops()} disabled={loading}>
            <ArrowClockwise size={14} />
            <span>Tải lại ({rows.length})</span>
          </button>
        </div>

        <div className="adm-table-wrap">
          <table className="adm-data-table">
            <thead>
              <tr>
                <th>Gian hàng &amp; Chủ shop</th>
                <th>Huy hiệu sàn</th>
                <th>Sản phẩm</th>
                <th>GMV &amp; Đơn</th>
                <th>Tỷ lệ hủy / Cờ AI</th>
                <th>Điểm phạt</th>
                <th>Trạng thái</th>
                <th>Thao tác 1-click</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                    Đang tải danh sách gian hàng...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                    Không có gian hàng nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                rows.map((shop) => (
                  <tr key={shop.id}>
                    <td>
                      <div className="adm-entity-cell">
                        {shop.logoUrl ? (
                          <img src={shop.logoUrl} alt="" className="adm-thumb" />
                        ) : (
                          <span className="adm-thumb-fallback">
                            <Storefront size={18} weight="duotone" />
                          </span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13.5 }}>{shop.name}</strong>
                            {shop.badge === 'MALL' && (
                              <span className="adm-badge-mall">
                                <Crown size={11} weight="fill" /> Mall
                              </span>
                            )}
                            {shop.badge === 'PREFERRED' && (
                              <span className="adm-badge-pref">
                                <Star size={11} weight="fill" /> Yêu thích
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                            {shop.ownerName} · {shop.ownerEmailMasked}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <select
                        className="adm-select"
                        style={{ minWidth: 128, fontSize: 12 }}
                        aria-label={`Huy hiệu của ${shop.name}`}
                        value={shop.badge}
                        disabled={busyId === shop.id}
                        onChange={(e) => void handleBadgeChange(shop, e.target.value as ShopBadgeType)}
                      >
                        {SHOP_BADGES.map((b) => (
                          <option key={b} value={b}>
                            {SHOP_BADGE_LABELS_VI[b]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <strong>{shop.activeProductCount}</strong> / {shop.productCount}
                      <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                        {shop.voucherCount} voucher mở
                      </div>
                    </td>
                    <td>
                      <strong style={{ color: 'var(--adm-plum)' }}>{formatVnd(shop.gmvVnd)}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                        {shop.orderCount} đơn hàng
                      </div>
                    </td>
                    <td>
                      <div>Hủy: <strong>{shop.cancelRatePct}%</strong></div>
                      <div style={{ fontSize: 11.5, color: shop.unresolvedFlagCount > 0 ? '#b91c1c' : 'var(--adm-muted)' }}>
                        {shop.unresolvedFlagCount} review gắn cờ
                      </div>
                    </td>
                    <td>
                      <span
                        className={`adm-pill ${
                          shop.penaltyPoints >= 3
                            ? 'is-danger'
                            : shop.penaltyPoints > 0
                              ? 'is-warn'
                              : 'is-ok'
                        }`}
                      >
                        {shop.penaltyPoints} điểm
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                        <span className={`adm-pill ${shop.adminRestricted ? 'is-danger' : 'is-ok'}`}>
                          {shop.adminRestricted ? 'Admin tạm khóa' : 'Đang mở bán'}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--adm-muted)' }}>
                          Shop đặt: {shop.sellerStatus}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="adm-row-actions">
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm"
                          disabled={busyId === shop.id}
                          onClick={() => {
                            setReasonCode('QUALITY_ISSUE');
                            setModalTarget({ shop, action: 'WARN' });
                          }}
                        >
                          <ShieldWarning size={14} />
                          <span>Nhắc nhở</span>
                        </button>
                        {shop.adminRestricted ? (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-plum"
                            disabled={busyId === shop.id}
                            onClick={() => {
                              setReasonCode('ISSUE_RESOLVED');
                              setModalTarget({ shop, action: 'RESTORE_SALE' });
                            }}
                          >
                            <CheckCircle size={14} />
                            <span>Mở khóa</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm"
                            style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                            disabled={busyId === shop.id}
                            onClick={() => {
                              setReasonCode('POLICY_VIOLATION');
                              setModalTarget({ shop, action: 'RESTRICT' });
                            }}
                          >
                            <Prohibit size={14} />
                            <span>Tạm khóa</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalTarget && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="adm-modal-card">
            <h3>
              {modalTarget.action === 'WARN'
                ? `Gửi nhắc nhở tới ${modalTarget.shop.name}`
                : modalTarget.action === 'RESTRICT'
                  ? `Tạm khóa gian hàng ${modalTarget.shop.name}`
                  : `Mở khóa bán lại cho ${modalTarget.shop.name}`}
            </h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--adm-muted)', lineHeight: 1.55 }}>
              {modalTarget.action === 'RESTRICT'
                ? 'Gian hàng sẽ biến mất khỏi trang chủ, Visual Search, Bàn cân và Buyer AI; đơn mới bị chặn nhưng đơn cũ vẫn giữ nguyên. Thông báo sẽ gửi về Chuông của chủ shop.'
                : modalTarget.action === 'WARN'
                  ? 'Gửi cảnh báo vi phạm tới Chuông Kênh Chủ Shop mà không gián đoạn hoạt động bán hiện tại.'
                  : 'Gỡ bỏ lệnh hạn chế Admin; các sản phẩm chủ shop tự ẩn (INACTIVE) vẫn được giữ nguyên.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor="shop-mod-reason" style={{ fontSize: 12, fontWeight: 700 }}>
                Chọn mã lý do bắt buộc (ghi vào Nhật ký Kiểm toán)
              </label>
              <select
                id="shop-mod-reason"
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
                onClick={() => void handleConfirmModeration()}
              >
                Xác nhận lưu quyết định
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
