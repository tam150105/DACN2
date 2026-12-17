import { useMemo, useState } from 'react';
import {
  CheckCircle,
  Clock,
  Coin,
  CreditCard,
  Info,
  Money,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import { SellerDashboardOverviewDto } from '../../services/sellerApi';

interface SellerFinanceTabProps {
  overview: SellerDashboardOverviewDto | null;
}

function formatShortDate(iso: string): string {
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

export function SellerFinanceTab({ overview }: SellerFinanceTabProps) {
  const [filterState, setFilterState] = useState<
    'ALL' | 'SETTLED' | 'PENDING' | 'CANCELLED'
  >('ALL');

  const finance = overview?.finance;

  const filteredTx = useMemo(() => {
    const list = finance?.recentTransactions ?? [];
    if (filterState === 'ALL') return list;
    return list.filter((tx) => tx.settlementState === filterState);
  }, [finance, filterState]);

  if (!overview || !finance) {
    return (
      <div className="sc-panel">
        <p className="sc-muted-text">Đang tải dữ liệu Tài chính / Doanh thu...</p>
      </div>
    );
  }

  const totalMethodVolume = Math.max(
    1,
    finance.codRevenueVnd + finance.vnpayRevenueVnd,
  );
  const codPct = Math.round((finance.codRevenueVnd / totalMethodVolume) * 100);
  const vnpayPct = 100 - codPct;

  return (
    <div className="sc-stack-col">
      <div className="sc-info-banner">
        <Info size={17} weight="fill" />
        <span>
          Số liệu tài chính tổng hợp trực tiếp từ các đơn hàng thực tế trong kỳ (thanh toán khi
          nhận hàng và thanh toán trực tuyến VNPay).
        </span>
      </div>

      {/* 4 Balance Cards */}
      <div className="seller-kpi-grid">
        <div className="seller-kpi-card is-success">
          <div className="seller-kpi-label">
            <CheckCircle size={15} weight="fill" /> Doanh thu Đã ghi nhận
          </div>
          <div className="seller-kpi-value">{formatVnd(finance.settledRevenueVnd)}</div>
        </div>

        <div className="seller-kpi-card is-warning">
          <div className="seller-kpi-label">
            <Clock size={15} weight="duotone" /> Chờ ghi nhận (Đang xử lý)
          </div>
          <div className="seller-kpi-value">{formatVnd(finance.pendingSettlementVnd)}</div>
        </div>

        <div className="seller-kpi-card">
          <div className="seller-kpi-label">
            <Money size={15} weight="duotone" /> Doanh số COD
          </div>
          <div className="seller-kpi-value">{formatVnd(finance.codRevenueVnd)}</div>
        </div>

        <div className="seller-kpi-card is-rose">
          <div className="seller-kpi-label">
            <CreditCard size={15} weight="fill" /> Doanh số VNPay
          </div>
          <div className="seller-kpi-value">{formatVnd(finance.vnpayRevenueVnd)}</div>
        </div>
      </div>

      {/* Payment Channel Split Visualization */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h2>Cơ cấu Kênh thanh toán (COD và VNPay)</h2>
            <p>Tính trên tổng tiền hàng của các đơn chưa hủy</p>
          </div>
          <span className="sc-soft-badge">
            <Coin size={14} weight="fill" /> Tổng {formatVnd(finance.codRevenueVnd + finance.vnpayRevenueVnd)}
          </span>
        </div>

        <div className="sc-split-bar" aria-label="Tỷ trọng COD và VNPay">
          <div
            className="sc-split-seg is-cod"
            style={{ width: `${codPct}%` }}
            title={`COD: ${codPct}%`}
          >
            {codPct >= 14 ? `COD ${codPct}%` : ''}
          </div>
          <div
            className="sc-split-seg is-vnpay"
            style={{ width: `${vnpayPct}%` }}
            title={`VNPay: ${vnpayPct}%`}
          >
            {vnpayPct >= 14 ? `VNPay ${vnpayPct}%` : ''}
          </div>
        </div>

        <div className="sc-split-legend">
          <span>
            <i className="dot is-cod" /> COD Thu hộ: <strong>{formatVnd(finance.codRevenueVnd)}</strong> ({codPct}%)
          </span>
          <span>
            <i className="dot is-vnpay" /> VNPay: <strong>{formatVnd(finance.vnpayRevenueVnd)}</strong> ({vnpayPct}%)
          </span>
        </div>
      </section>

      {/* Settlement Transactions Table */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h2>Chi tiết Đối soát Đơn hàng</h2>
            <p>Theo dõi trạng thái thanh toán &amp; ghi nhận doanh thu từng đơn</p>
          </div>

          <div className="seller-filter-pills">
            {(
              [
                { value: 'ALL', label: 'Tất cả' },
                { value: 'SETTLED', label: 'Đã ghi nhận' },
                { value: 'PENDING', label: 'Chờ ghi nhận' },
                { value: 'CANCELLED', label: 'Đã hủy' },
              ] as const
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                className={`seller-filter-pill ${filterState === f.value ? 'is-active' : ''}`}
                onClick={() => setFilterState(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <p className="sc-muted-text">Chưa có giao dịch đối soát khớp bộ lọc.</p>
        ) : (
          <div className="sc-table-scroll">
            <table className="sc-table">
              <thead>
                <tr>
                  <th>Mã đơn hàng</th>
                  <th>Ngày tạo</th>
                  <th>Phương thức</th>
                  <th>Trạng thái đơn</th>
                  <th>Tiền hàng</th>
                  <th>Phí ship</th>
                  <th>Tổng thanh toán</th>
                  <th>Đối soát</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.map((tx) => (
                  <tr key={tx.orderId}>
                    <td>
                      <code className="sc-code-pill">#{tx.orderCode}</code>
                    </td>
                    <td>{formatShortDate(tx.createdAt)}</td>
                    <td>
                      {tx.paymentMethod !== 'COD' ? (
                        <span className="seller-badge seller-badge-info">
                          {tx.paymentMethod === 'SEPAY_SANDBOX' ? 'SePay' : 'VNPay'} · {tx.paymentStatus}
                        </span>
                      ) : (
                        <span className="seller-badge seller-badge-neutral">COD</span>
                      )}
                    </td>
                    <td>{tx.orderStatus}</td>
                    <td>
                      <strong>{formatVnd(tx.goodsSubtotal)}</strong>
                    </td>
                    <td>{formatVnd(tx.shippingFee)}</td>
                    <td>
                      <strong className="is-rose-txt">{formatVnd(tx.grandTotal)}</strong>
                    </td>
                    <td>
                      {tx.settlementState === 'SETTLED' ? (
                        <span className="seller-badge seller-badge-success">
                          Đã ghi nhận
                        </span>
                      ) : tx.settlementState === 'PENDING' ? (
                        <span className="seller-badge seller-badge-warning">
                          Chờ ghi nhận
                        </span>
                      ) : (
                        <span className="seller-badge seller-badge-danger">Đã hủy</span>
                      )}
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
