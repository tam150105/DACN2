import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Clock,
  CreditCard,
  Lightning,
  Lock,
  MagnifyingGlass,
  MapPin,
  Money,
  Package,
  Printer,
  Truck,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import { PAYMENT_METHOD_LABELS } from '../../services/orderApi';
import {
  batchConfirmSellerOrders,
  confirmSellerOrder,
  fetchSellerOrders,
  OrderStatus,
  SellerOrderDto,
  ShippingZone,
  shipSellerOrder,
} from '../../services/sellerOrderApi';
import '../../styles/seller.css';

interface SellerOrdersTabProps {
  token: string;
  shopId: string | null;
  initialStatusFilter?: FilterStatus;
  onPendingCountChange?: (count: number) => void;
}

export type FilterStatus = 'ALL' | OrderStatus;

const STATUS_FILTERS: Array<{ value: FilterStatus; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING_CONFIRM', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Chờ lấy hàng' },
  { value: 'SHIPPING', label: 'Đang giao' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const ORDER_STATUS_META: Record<OrderStatus, { label: string; badgeClass: string }> = {
  PENDING_CONFIRM: { label: 'Chờ xác nhận', badgeClass: 'seller-badge-warning' },
  CONFIRMED: { label: 'Chờ lấy hàng', badgeClass: 'seller-badge-info' },
  SHIPPING: { label: 'Đang giao hàng', badgeClass: 'seller-badge-shipping' },
  COMPLETED: { label: 'Hoàn thành', badgeClass: 'seller-badge-success' },
  CANCELLED: { label: 'Đã hủy', badgeClass: 'seller-badge-danger' },
};

const ZONE_LABELS: Record<ShippingZone, string> = {
  SAME_PROVINCE: 'Nội tỉnh',
  SAME_REGION: 'Nội miền',
  INTER_REGION: 'Liên miền',
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SellerOrdersTab({
  token,
  shopId,
  initialStatusFilter = 'ALL',
  onPendingCountChange,
}: SellerOrdersTabProps) {
  const [orders, setOrders] = useState<SellerOrderDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>(initialStatusFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [waybillOrder, setWaybillOrder] = useState<SellerOrderDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const data = await fetchSellerOrders(token, 'ALL');
      setOrders(data);
      const pending = data.filter((o) => o.orderStatus === 'PENDING_CONFIRM').length;
      onPendingCountChange?.(pending);
      setSelectedIds([]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không tải được danh sách đơn hàng của gian hàng.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, onPendingCountChange]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, shopId]);

  const countsByStatus = useMemo(() => {
    const map: Record<FilterStatus, number> = {
      ALL: orders.length,
      PENDING_CONFIRM: 0,
      CONFIRMED: 0,
      SHIPPING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const o of orders) {
      map[o.orderStatus] = (map[o.orderStatus] || 0) + 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.orderStatus !== statusFilter) return false;
      if (!q) return true;
      const inOrder =
        (o.orderCode ?? '').toLowerCase().includes(q) ||
        (o.shippingAddress?.fullName ?? '').toLowerCase().includes(q) ||
        (o.shippingAddress?.phone ?? '').toLowerCase().includes(q);
      if (inOrder) return true;
      return (o.items ?? []).some(
        (i) =>
          (i.productName ?? '').toLowerCase().includes(q) ||
          (i.skuCode ?? '').toLowerCase().includes(q),
      );
    });
  }, [orders, statusFilter, searchQuery]);

  const eligibleBatchIds = useMemo(
    () =>
      filteredOrders
        .filter(
          (o) =>
            o.orderStatus === 'PENDING_CONFIRM' &&
            (o.paymentMethod === 'COD' || o.paymentStatus === 'PAID'),
        )
        .map((o) => o.id),
    [filteredOrders],
  );

  const allEligibleSelected =
    eligibleBatchIds.length > 0 &&
    eligibleBatchIds.every((id) => selectedIds.includes(id));

  function toggleSelectOrder(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleSelectAllEligible() {
    if (allEligibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleBatchIds);
    }
  }

  async function handleBatchConfirm() {
    if (selectedIds.length === 0) return;
    setBatchBusy(true);
    setFeedback(null);
    try {
      const res = await batchConfirmSellerOrders(token, selectedIds);
      await loadOrders();
      setFeedback({
        type: res.confirmedIds.length > 0 ? 'ok' : 'err',
        text:
          res.skipped.length > 0
            ? `Đã xác nhận hàng loạt ${res.confirmedIds.length} đơn; bỏ qua ${res.skipped.length} đơn (${res.skipped[0]?.reason}).`
            : `Đã xác nhận hàng loạt thành công ${res.confirmedIds.length} đơn hàng! Sẵn sàng bàn giao vận chuyển.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xác nhận hàng loạt thất bại.',
      });
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleConfirmOrder(order: SellerOrderDto) {
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      const updated = await confirmSellerOrder(token, order.id);
      setOrders((prev) => {
        const next = prev.map((o) => (o.id === updated.id ? updated : o));
        onPendingCountChange?.(
          next.filter((o) => o.orderStatus === 'PENDING_CONFIRM').length,
        );
        return next;
      });
      setSelectedIds((prev) => prev.filter((id) => id !== updated.id));
      setFeedback({
        type: 'ok',
        text: `Đã xác nhận đơn hàng ${updated.orderCode}. Bạn có thể in phiếu & bàn giao Shipper ngay bây giờ.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xác nhận đơn hàng thất bại.',
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleShipOrder(order: SellerOrderDto) {
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      const updated = await shipSellerOrder(token, order.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setFeedback({
        type: 'ok',
        text: `Đơn hàng ${updated.orderCode} đã chuyển sang trạng thái Đang giao (SHIPPING).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Chuyển trạng thái giao hàng thất bại.',
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* KPI Summary Strip */}
      <div className="seller-kpi-grid">
        <div className="seller-kpi-card">
          <div className="seller-kpi-label">
            <Package size={15} weight="duotone" /> Tổng đơn của Shop
          </div>
          <div className="seller-kpi-value">{countsByStatus.ALL}</div>
        </div>
        <div className="seller-kpi-card is-warning">
          <div className="seller-kpi-label">
            <Clock size={15} weight="duotone" /> Chờ xác nhận
          </div>
          <div className="seller-kpi-value">{countsByStatus.PENDING_CONFIRM}</div>
        </div>
        <div className="seller-kpi-card is-rose">
          <div className="seller-kpi-label">
            <Truck size={15} weight="duotone" /> Đang giao hàng
          </div>
          <div className="seller-kpi-value">{countsByStatus.SHIPPING}</div>
        </div>
        <div className="seller-kpi-card is-success">
          <div className="seller-kpi-label">
            <CheckCircle size={15} weight="duotone" /> Đã hoàn thành
          </div>
          <div className="seller-kpi-value">{countsByStatus.COMPLETED}</div>
        </div>
      </div>

      {/* Filter Bar (6 Shopee Tabs), Search & Refresh */}
      <div className="seller-orders-toolbar">
        <div className="seller-filter-pills">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`seller-filter-pill${active ? ' is-active' : ''}`}
              >
                <span>{f.label}</span>
                <span className="seller-filter-count">
                  {countsByStatus[f.value]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="seller-toolbar-right">
          <div className="seller-search-box">
            <MagnifyingGlass size={15} weight="bold" />
            <input
              type="search"
              className="seller-search-input"
              placeholder="Tìm mã đơn, tên khách, SKU..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="seller-refresh-btn"
          >
            <ArrowClockwise size={15} weight="bold" />
            {loading ? 'Đang tải...' : 'Làm mới'}
          </button>
        </div>
      </div>

      {/* Shopee Giao Hàng Loạt / Batch Confirm Bar */}
      {eligibleBatchIds.length > 0 && (
        <div className="sc-batch-bar">
          <label className="sc-batch-check-all">
            <input
              type="checkbox"
              checked={allEligibleSelected}
              onChange={toggleSelectAllEligible}
            />
            <span>
              Chọn tất cả đơn đủ điều kiện xác nhận ({eligibleBatchIds.length} đơn)
            </span>
          </label>

          <button
            type="button"
            disabled={selectedIds.length === 0 || batchBusy}
            className="seller-btn-primary"
            onClick={() => void handleBatchConfirm()}
          >
            <CheckCircle size={16} weight="bold" />
            {batchBusy
              ? 'Đang xác nhận hàng loạt...'
              : `Xác nhận hàng loạt (${selectedIds.length})`}
          </button>
        </div>
      )}

      {/* Feedback Alert */}
      {feedback && (
        <div
          role="status"
          className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle size={18} weight="fill" />
          ) : (
            <WarningCircle size={18} weight="fill" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Order Cards List */}
      {loading && orders.length === 0 ? (
        <div className="sc-panel">
          <p className="sc-muted-text">Đang tải danh sách đơn hàng của gian hàng...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="sc-empty-box">
          <Package size={40} weight="duotone" color="var(--ink-subtle)" />
          <strong>Chưa có đơn hàng nào khớp bộ lọc</strong>
          <p>Khi khách đặt hàng cho gian hàng của bạn, đơn sẽ tự động xuất hiện tại đây.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredOrders.map((order) => {
            const isSepayTest = order.paymentMethod === 'SEPAY_SANDBOX';
            const statusMeta = ORDER_STATUS_META[order.orderStatus] ?? {
              label: order.orderStatus || 'Không rõ',
              badgeClass: 'seller-badge-neutral',
            };
            const isOnlinePaymentPending =
              order.paymentMethod !== 'COD' &&
              order.paymentStatus !== 'PAID';
            const canBatchCheck =
              order.orderStatus === 'PENDING_CONFIRM' && !isOnlinePaymentPending;
            const checked = selectedIds.includes(order.id);
            const isBusy = busyOrderId === order.id;

            return (
              <article
                key={order.id}
                className={`seller-order-card${isOnlinePaymentPending ? ' is-vnpay-locked' : ''}${
                  checked ? ' is-batch-selected' : ''
                }`}
              >
                {/* Card Header */}
                <div className="seller-order-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {canBatchCheck && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectOrder(order.id)}
                        aria-label={`Chọn đơn ${order.orderCode} để xác nhận hàng loạt`}
                      />
                    )}
                    <span className="seller-order-code">#{order.orderCode}</span>
                    <span className="seller-order-time">
                      Đặt lúc: {formatDateTime(order.createdAt)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {order.paymentMethod === 'COD' ? (
                      <span className="seller-badge seller-badge-neutral">
                        <Money size={14} weight="duotone" />
                        COD · {order.paymentStatus === 'PAID' ? 'Đã thu tiền' : 'Thu khi giao'}
                      </span>
                    ) : order.paymentStatus === 'PAID' ? (
                      <span className="seller-badge seller-badge-success">
                        <CreditCard size={14} weight="fill" />
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]} · Đã thanh toán
                      </span>
                    ) : (
                      <span className="seller-badge seller-badge-danger">
                        <Lock size={13} weight="fill" />
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]} · Chờ thanh toán
                      </span>
                    )}

                    <span className={`seller-badge ${statusMeta.badgeClass}`}>
                      {statusMeta.label}
                    </span>
                  </div>
                </div>

                {/* Shipping & Address Info */}
                <div className="seller-order-meta">
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, maxWidth: 620 }}>
                    <MapPin
                      size={16}
                      weight="duotone"
                      color="var(--brand-rose)"
                      style={{ flexShrink: 0, marginTop: 2 }}
                    />
                    <div>
                      <strong style={{ color: 'var(--ink)' }}>
                        {order.shippingAddress?.fullName || 'Khách mua hàng'}
                      </strong>{' '}
                      · {order.shippingAddress?.phone || '—'}
                      <div style={{ marginTop: 2 }}>
                        {order.shippingAddress?.addressLine || 'Địa chỉ giao hàng tiêu chuẩn'}
                        {order.shippingAddress?.province ? ` (${order.shippingAddress.province})` : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {order.shippingChannel === 'EXPRESS_2H' ? (
                      <span className="seller-badge seller-badge-rose">
                        <Lightning size={14} weight="fill" />
                        Hỏa tốc 2 Giờ · {order.distanceKm ?? 0} km (~{order.durationMinutes ?? 0} phút)
                      </span>
                    ) : (
                      <span className="seller-badge seller-badge-info">
                        <Truck size={14} weight="duotone" />
                        SPX Tiêu chuẩn ({ZONE_LABELS[order.shippingZone] ?? 'Tiêu chuẩn'}) · {order.distanceKm ?? 0} km
                      </span>
                    )}
                  </div>
                </div>

                {/* Order Items */}
                <div className="seller-order-items">
                  {order.items.map((item) => (
                    <div key={item.orderItemId} className="seller-order-item-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.productName}
                            className="seller-item-thumb"
                          />
                        ) : (
                          <div className="seller-item-placeholder">
                            <Package size={22} />
                          </div>
                        )}
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>
                            {item.productName}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--ink-subtle)', marginTop: 2 }}>
                            SKU:{' '}
                            <code style={{ fontFamily: 'var(--font-mono)' }}>
                              {item.skuCode}
                            </code>
                            {Object.keys(item.attributes || {}).length > 0 && (
                              <>
                                {' · '}
                                {Object.entries(item.attributes)
                                  .map(([k, v]) => `${k}: ${v}`)
                                  .join(', ')}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>
                          {formatVnd(item.unitSellingPrice * item.quantity)}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-subtle)' }}>
                          {formatVnd(item.unitSellingPrice)} × {item.quantity}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Card Footer & Actions */}
                <div className="seller-order-footer">
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    Tiền hàng: <strong>{formatVnd(order.goodsSubtotal)}</strong> · Phí ship:{' '}
                    <strong>{formatVnd(order.shippingFee)}</strong> · Tổng đơn:{' '}
                    <span className="seller-total-price">
                      {formatVnd(order.grandTotal)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {!isSepayTest && order.orderStatus !== 'CANCELLED' && (
                      <button
                        type="button"
                        className="seller-refresh-btn"
                        onClick={() => setWaybillOrder(order)}
                      >
                        <Printer size={15} weight="duotone" /> In phiếu giao hàng
                      </button>
                    )}

                    {order.orderStatus === 'PENDING_CONFIRM' && (
                      <>
                        {isOnlinePaymentPending && (
                          <span className="seller-d022-callout">
                            <WarningCircle size={15} weight="fill" />
                            Chờ khách thanh toán
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={isOnlinePaymentPending || isBusy}
                          onClick={() => void handleConfirmOrder(order)}
                          className="seller-btn-primary"
                        >
                          {isOnlinePaymentPending ? (
                            <Lock size={15} weight="bold" />
                          ) : (
                            <CheckCircle size={16} weight="bold" />
                          )}
                          {isBusy ? 'Đang xử lý...' : 'Xác nhận đơn'}
                        </button>
                      </>
                    )}

                    {order.orderStatus === 'CONFIRMED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleShipOrder(order)}
                        className="seller-btn-dark"
                      >
                        <Truck size={16} weight="bold" />
                        {isBusy ? 'Đang cập nhật...' : 'Giao cho Shipper'}
                      </button>
                    )}

                    {order.orderStatus === 'SHIPPING' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 12.5,
                          color: '#6d28d9',
                          fontWeight: 600,
                        }}
                      >
                        <Clock size={15} weight="duotone" />
                        Đang giao (bàn giao lúc {formatDateTime(order.shippedAt)})
                      </span>
                    )}

                    {order.orderStatus === 'COMPLETED' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 12.5,
                          color: 'var(--success)',
                          fontWeight: 700,
                        }}
                      >
                        <CheckCircle size={15} weight="fill" />
                        Hoàn thành ({order.completionSource === 'AUTO_72H' ? 'Tự động 72h' : 'Khách xác nhận'})
                      </span>
                    )}

                    {order.orderStatus === 'CANCELLED' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 12.5,
                          color: 'var(--danger)',
                          fontWeight: 600,
                        }}
                      >
                        <XCircle size={15} weight="fill" />
                        Đã hủy lúc {formatDateTime(order.cancelledAt)}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Printable Waybill Modal (`DAC-40`) */}
      {waybillOrder && (
        <div
          className="sc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Xem và In phiếu giao hàng"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWaybillOrder(null);
          }}
        >
          <div className="sc-waybill-sheet">
            <div className="sc-waybill-topbar no-print">
              <strong>Phiếu Giao Hàng</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="seller-btn-primary"
                  onClick={() => window.print()}
                >
                  <Printer size={15} weight="bold" /> In phiếu ngay
                </button>
                <button
                  type="button"
                  className="seller-refresh-btn"
                  onClick={() => setWaybillOrder(null)}
                >
                  <X size={15} weight="bold" />
                </button>
              </div>
            </div>

            <div className="sc-waybill-paper">
              <div className="sc-wb-head">
                <div>
                  <strong className="sc-wb-carrier">
                    {waybillOrder.shippingChannel === 'EXPRESS_2H'
                      ? 'ZENDO HỎA TỐC 2H'
                      : 'GIAO HÀNG TIÊU CHUẨN'}
                  </strong>
                  <span>Mã vận đơn: SPX-{waybillOrder.orderCode}</span>
                </div>
                <div className="sc-wb-barcode" aria-hidden="true">
                  |||| ||| || |||| || |||
                  <span>#{waybillOrder.orderCode}</span>
                </div>
              </div>

              <div className="sc-wb-parties">
                <div>
                  <small>TỪ (NGƯỜI GỬI):</small>
                  <strong>{waybillOrder.shopName}</strong>
                  <p>
                    {waybillOrder.pickupAddress?.addressLine || 'Kho lấy hàng gian hàng'}
                    {waybillOrder.pickupAddress?.province ? ` (${waybillOrder.pickupAddress.province})` : ''}
                  </p>
                </div>
                <div>
                  <small>ĐẾN (NGƯỜI NHẬN):</small>
                  <strong>
                    {waybillOrder.shippingAddress?.fullName || 'Khách mua hàng'} ·{' '}
                    {waybillOrder.shippingAddress?.phone || '—'}
                  </strong>
                  <p>
                    {waybillOrder.shippingAddress?.addressLine || 'Địa chỉ giao hàng tiêu chuẩn'}
                    {waybillOrder.shippingAddress?.province ? ` (${waybillOrder.shippingAddress.province})` : ''}
                  </p>
                </div>
              </div>

              <div className="sc-wb-items">
                <strong>
                  Nội dung hàng ({(waybillOrder.items ?? []).length} sản phẩm · Khối lượng:{' '}
                  {waybillOrder.totalWeightGrams ?? 0}g):
                </strong>
                <ul>
                  {(waybillOrder.items ?? []).map((item) => (
                    <li key={item.orderItemId}>
                      [{item.skuCode}] {item.productName} × <b>{item.quantity}</b>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="sc-wb-cod-row">
                <div>
                  <small>TIỀN THU NGƯỜI NHẬN (COD):</small>
                  <strong>
                    {waybillOrder.paymentMethod === 'COD' &&
                    waybillOrder.paymentStatus !== 'PAID'
                      ? formatVnd(waybillOrder.grandTotal)
                      : '0₫ (Đã thanh toán trực tuyến)'}
                  </strong>
                </div>
                <div className="sc-wb-route-meta">
                  Quãng đường: {waybillOrder.distanceKm ?? 0} km ·{' '}
                  {ZONE_LABELS[waybillOrder.shippingZone] ?? 'Tiêu chuẩn'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
