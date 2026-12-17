import {
  ArrowRight,
  ChartBar,
  CheckCircle,
  Clock,
  Coin,
  Fire,
  Package,
  PaintBrushBroad,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Star,
  Ticket,
  TrendUp,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  ActionProposalDto,
  ConfidenceLevel,
  SellerDashboardOverviewDto,
} from '../../services/sellerApi';
import { OrderStatus } from '../../services/sellerOrderApi';
import { ProductQuickFilter, SellerNavSection } from './SellerTypes';

const TOP3_CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  HIGH: 'Độ tin cậy: Cao',
  MEDIUM: 'Độ tin cậy: Trung bình',
  LOW: 'Độ tin cậy: Thấp',
};

interface SellerOverviewTabProps {
  overview: SellerDashboardOverviewDto | null;
  top3Today?: ActionProposalDto[];
  loading: boolean;
  days: 7 | 30;
  onDaysChange: (days: 7 | 30) => void;
  onJumpOrders: (status: 'ALL' | OrderStatus) => void;
  onJumpProducts: (filter: ProductQuickFilter) => void;
  onJumpReviews: (replyStatus: 'all' | 'unreplied') => void;
  onNavigateSection: (section: SellerNavSection) => void;
  onOpenProposalAction?: (proposal: ActionProposalDto) => void;
}

const HEALTH_META: Record<
  'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION',
  { label: string; cls: string }
> = {
  EXCELLENT: { label: 'Xuất sắc', cls: 'is-excellent' },
  GOOD: { label: 'Ổn định tốt', cls: 'is-good' },
  NEEDS_ATTENTION: { label: 'Cần cải thiện', cls: 'is-warn' },
};

function SalesAnalyticsSvgChart({
  series,
}: {
  series: Array<{ date: string; revenueVnd: number; orderCount: number }>;
}) {
  const width = 660;
  const height = 210;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 34;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxRev = Math.max(100000, ...series.map((d) => d.revenueVnd));
  const maxOrd = Math.max(2, ...series.map((d) => d.orderCount));
  const stepX = series.length > 0 ? plotW / series.length : plotW;
  const barW = Math.max(6, Math.min(26, stepX * 0.52));

  const linePoints = series
    .map((pt, idx) => {
      const cx = padL + idx * stepX + stepX / 2;
      const cy = padT + plotH - (pt.orderCount / maxOrd) * (plotH * 0.85);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  const formatShortK = (val: number) => {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}tr`;
    if (val >= 1000) return `${Math.round(val / 1000)}k`;
    return String(val);
  };

  return (
    <div className="sc-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="sc-chart-svg"
        role="img"
        aria-label="Biểu đồ doanh thu và số đơn theo ngày"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#f1f5f9"
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#71717a"
              >
                {formatShortK(Math.round(maxRev * ratio))}
              </text>
            </g>
          );
        })}

        {series.map((pt, idx) => {
          const barH = Math.max(
            pt.revenueVnd > 0 ? 4 : 0,
            (pt.revenueVnd / maxRev) * plotH,
          );
          const bx = padL + idx * stepX + (stepX - barW) / 2;
          const by = padT + plotH - barH;
          const showLabel =
            series.length <= 10 ||
            idx === 0 ||
            idx === series.length - 1 ||
            idx % Math.ceil(series.length / 6) === 0;
          const shortDate = pt.date.slice(5).split('-').reverse().join('/');

          return (
            <g key={pt.date}>
              <rect
                x={bx}
                y={by}
                width={barW}
                height={barH}
                rx={4}
                fill="#fda4af"
              >
                <title>{`${shortDate}: Doanh thu ${formatVnd(pt.revenueVnd)} · ${pt.orderCount} đơn`}</title>
              </rect>
              {showLabel && (
                <text
                  x={padL + idx * stepX + stepX / 2}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#71717a"
                >
                  {shortDate}
                </text>
              )}
            </g>
          );
        })}

        {series.length >= 2 && (
          <polyline
            fill="none"
            stroke="#e11d48"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
          />
        )}

        {series.map((pt, idx) => {
          const cx = padL + idx * stepX + stepX / 2;
          const cy = padT + plotH - (pt.orderCount / maxOrd) * (plotH * 0.85);
          return (
            <circle
              key={`dot-${pt.date}`}
              cx={cx}
              cy={cy}
              r={3.2}
              fill="#e11d48"
              stroke="#ffffff"
              strokeWidth={1.3}
            >
              <title>{`${pt.date}: ${pt.orderCount} đơn hàng · ${formatVnd(pt.revenueVnd)}`}</title>
            </circle>
          );
        })}
      </svg>

      <div className="sc-chart-legend">
        <span>
          <i className="dot is-bar" /> Doanh thu (₫)
        </span>
        <span>
          <i className="dot is-line" /> Số đơn hàng
        </span>
      </div>
    </div>
  );
}

export function SellerOverviewTab({
  overview,
  top3Today = [],
  loading,
  days,
  onDaysChange,
  onJumpOrders,
  onJumpProducts,
  onJumpReviews,
  onNavigateSection,
  onOpenProposalAction,
}: SellerOverviewTabProps) {
  if (!overview && loading) {
    return (
      <div className="sc-panel">
        <p className="sc-muted-text">Đang tải số liệu Tổng quan Kênh Người Bán...</p>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="sc-panel">
        <p className="sc-muted-text">
          Chưa có dữ liệu tổng quan gian hàng. Hãy bấm Làm mới để đồng bộ lại.
        </p>
      </div>
    );
  }

  const healthMeta = HEALTH_META[overview.operationalHealth.grade];

  const todoTiles: Array<{
    label: string;
    count: number;
    tone: 'rose' | 'amber' | 'blue' | 'ink' | 'danger';
    onClick: () => void;
  }> = [
    {
      label: 'Chờ xác nhận',
      count: overview.todoCounts.pendingConfirmOrders,
      tone: 'rose',
      onClick: () => onJumpOrders('PENDING_CONFIRM'),
    },
    {
      label: 'Chờ lấy hàng',
      count: overview.todoCounts.readyToShipOrders,
      tone: 'blue',
      onClick: () => onJumpOrders('CONFIRMED'),
    },
    {
      label: 'Đang giao',
      count: overview.todoCounts.shippingOrders,
      tone: 'blue',
      onClick: () => onJumpOrders('SHIPPING'),
    },
    {
      label: 'Đơn hủy',
      count: overview.todoCounts.cancelledOrders,
      tone: 'danger',
      onClick: () => onJumpOrders('CANCELLED'),
    },
    {
      label: 'SP hết hàng',
      count: overview.todoCounts.outOfStockProducts,
      tone: 'danger',
      onClick: () => onJumpProducts('OUT_OF_STOCK'),
    },
    {
      label: 'SP sắp hết (≤5)',
      count: overview.todoCounts.lowStockProducts,
      tone: 'amber',
      onClick: () => onJumpProducts('ACTIVE'),
    },
    {
      label: 'SP dính Khiên Vàng',
      count: overview.todoCounts.warningShieldProducts,
      tone: 'amber',
      onClick: () => onJumpProducts('WARNING_SHIELD'),
    },
    {
      label: 'Đánh giá chưa trả lời',
      count: overview.todoCounts.unrepliedReviews,
      tone: 'ink',
      onClick: () => onJumpReviews('unreplied'),
    },
  ];

  return (
    <div className="sc-overview-grid">
      {/* Left 70% Column */}
      <div className="sc-overview-main">
        {/* Sprint 5 S5-M1: Top-3 Highest Impact Priorities Today */}
        {top3Today.length > 0 && (
          <section className="sc-panel sc-top3-card" aria-label="3 Việc Ưu Tiên Hôm Nay">
            <div className="sc-panel-head">
              <div>
                <h2>
                  <Fire size={18} weight="fill" color="#e11d48" /> 3 Việc Ưu Tiên Hôm Nay
                </h2>
                <p>
                  Top-3 hành động đáng tiền nhất được AI Vận hành xếp hạng theo giá trị ước tính
                </p>
              </div>
              <span className="sc-soft-badge">S5-M1 · Top 3</span>
            </div>

            <div className="sc-top3-grid">
              {top3Today.slice(0, 3).map((item, idx) => (
                <article key={item.id} className="sc-top3-item">
                  <div className="sc-top3-item-top">
                    <span className="sc-top3-rank">#{idx + 1}</span>
                    <span
                      className={`sc-conf-pill is-${item.confidenceLevel.toLowerCase()}`}
                    >
                      {TOP3_CONFIDENCE_LABEL[item.confidenceLevel]}
                    </span>
                  </div>
                  <strong>{item.title}</strong>
                  <p>{item.summary}</p>
                  <div className="sc-top3-item-foot">
                    <span className="sc-top3-impact">
                      +{formatVnd(item.estimatedImpactVnd)}
                    </span>
                    <button
                      type="button"
                      className="sc-mini-btn is-dark"
                      onClick={() =>
                        onOpenProposalAction
                          ? onOpenProposalAction(item)
                          : onNavigateSection(
                              item.type === 'INVENTORY_RESTOCK'
                                ? 'ai_inventory'
                                : 'ai_optimizer',
                            )
                      }
                    >
                      Xử lý ngay <ArrowRight size={13} weight="bold" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Card 1: To-Do List */}
        <section className="sc-panel" aria-label="Danh sách cần làm">
          <div className="sc-panel-head">
            <div>
              <h2>Danh sách cần làm</h2>
              <p>Những việc bạn cần xử lý ngay trong ngày · Bấm vào từng mục để mở nhanh</p>
            </div>
            {overview.source === 'computed' && (
              <span className="sc-soft-badge">Tổng hợp từ dữ liệu Shop</span>
            )}
          </div>

          <div className="sc-todo-grid">
            {todoTiles.map((tile) => (
              <button
                key={tile.label}
                type="button"
                className={`sc-todo-tile is-${tile.tone}`}
                onClick={tile.onClick}
              >
                <strong>{tile.count}</strong>
                <span>{tile.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Card 2: Sales Analytics 7/30 days */}
        <section className="sc-panel" aria-label="Phân tích bán hàng">
          <div className="sc-panel-head">
            <div>
              <h2>Phân tích bán hàng ({days} ngày qua)</h2>
              <p>Số liệu tổng hợp thực tế từ đơn hàng &amp; đánh giá xác thực</p>
            </div>

            <div className="sc-days-switch" role="group" aria-label="Chọn khoảng thời gian">
              <button
                type="button"
                className={days === 7 ? 'is-active' : ''}
                onClick={() => onDaysChange(7)}
              >
                7 ngày
              </button>
              <button
                type="button"
                className={days === 30 ? 'is-active' : ''}
                onClick={() => onDaysChange(30)}
              >
                30 ngày
              </button>
            </div>
          </div>

          <div className="sc-mini-kpi-row">
            <div className="sc-mini-kpi">
              <span>
                <Coin size={14} weight="duotone" /> Doanh thu ({days}N)
              </span>
              <strong className="is-rose">
                {formatVnd(overview.kpis.grossRevenueVnd)}
              </strong>
            </div>
            <div className="sc-mini-kpi">
              <span>
                <Package size={14} weight="duotone" /> Tổng đơn hàng
              </span>
              <strong>{overview.kpis.totalOrders}</strong>
            </div>
            <div className="sc-mini-kpi">
              <span>
                <CheckCircle size={14} weight="duotone" /> Tỷ lệ hoàn tất
              </span>
              <strong>{overview.kpis.completionRatePercent}%</strong>
            </div>
            <div className="sc-mini-kpi">
              <span>
                <TrendUp size={14} weight="duotone" /> Giá trị TB/đơn
              </span>
              <strong>{formatVnd(overview.kpis.avgOrderValueVnd)}</strong>
            </div>
          </div>

          <SalesAnalyticsSvgChart series={overview.dailySeries} />

          {/* Top Products Selling */}
          <div className="sc-sub-block">
            <div className="sc-sub-head">
              <h3>
                <Fire size={16} weight="fill" /> Top sản phẩm nổi bật của Shop
              </h3>
              <button
                type="button"
                className="sc-link-btn"
                onClick={() => onJumpProducts('ALL')}
              >
                Xem tất cả ({overview.kpis.activeProducts} SP đang bán) →
              </button>
            </div>

            {overview.topProducts.length === 0 ? (
              <p className="sc-muted-text">Chưa có dữ liệu sản phẩm bán chạy trong kỳ.</p>
            ) : (
              <div className="sc-top-list">
                {overview.topProducts.map((tp, idx) => (
                  <div key={tp.productId} className="sc-top-row">
                    <span className="sc-top-rank">#{idx + 1}</span>
                    {tp.imageUrl ? (
                      <img src={tp.imageUrl} alt="" className="sc-top-thumb" />
                    ) : (
                      <div className="sc-top-thumb is-empty">
                        <Package size={16} />
                      </div>
                    )}
                    <div className="sc-top-meta">
                      <strong>{tp.name}</strong>
                      <span>
                        Đã bán: <b>{tp.soldQty}</b> · Tồn kho: <b>{tp.totalStock}</b> · ★{' '}
                        {tp.trustRating > 0 ? tp.trustRating.toFixed(1) : 'Mới'}
                      </span>
                    </div>
                    <strong className="sc-top-rev">{formatVnd(tp.revenueVnd)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Right 30% Column */}
      <aside className="sc-overview-side">
        {/* Card 3: Operational Health */}
        <section className="sc-panel" aria-label="Hiệu quả bán hàng">
          <div className="sc-panel-head">
            <div>
              <h2>Hiệu quả bán hàng</h2>
              <p>Đánh giá sức khỏe vận hành Shop</p>
            </div>
            <span className={`sc-health-pill ${healthMeta.cls}`}>
              {healthMeta.label}
            </span>
          </div>

          <div className="sc-health-metrics">
            <div className="sc-health-row">
              <span>
                <ShieldCheck size={15} weight="fill" /> AI Trust Score trung bình
              </span>
              <strong>{overview.operationalHealth.avgTrustScorePercent}%</strong>
            </div>
            <div className="sc-health-bar">
              <span
                style={{
                  width: `${Math.min(100, overview.operationalHealth.avgTrustScorePercent)}%`,
                }}
              />
            </div>

            <div className="sc-health-row">
              <span>
                <Star size={15} weight="fill" /> Sao thực trung bình
              </span>
              <strong>{overview.kpis.avgTrustRating.toFixed(2)}★</strong>
            </div>

            <div className="sc-health-row">
              <span>
                <Clock size={15} weight="duotone" /> Tỷ lệ phản hồi đánh giá
              </span>
              <strong>{overview.operationalHealth.replyRatePercent}%</strong>
            </div>

            <div className="sc-health-row">
              <span>
                <WarningCircle size={15} weight="duotone" /> Tỷ lệ hủy đơn
              </span>
              <strong>{overview.operationalHealth.cancelRatePercent}%</strong>
            </div>

            <div className="sc-health-row">
              <span>
                <ShieldWarning size={15} weight="fill" /> Sản phẩm Khiên Vàng
              </span>
              <strong>{overview.operationalHealth.warningShieldCount}</strong>
            </div>
          </div>

          <ul className="sc-health-notes">
            {overview.operationalHealth.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </section>

        {/* Card 4: Zendo Operations Suggestions */}
        <section className="sc-panel sc-promo-side-card" aria-label="Gợi ý vận hành Zendo">
          <div className="sc-panel-head">
            <div>
              <h2>Gợi ý vận hành Zendo</h2>
              <p>Tối ưu chuyển đổi &amp; trải nghiệm cửa hàng</p>
            </div>
            <ChartBar size={18} weight="duotone" color="#2563eb" />
          </div>

          <div className="sc-quick-actions-col">
            <button
              type="button"
              className="sc-quick-action-btn"
              onClick={() => onNavigateSection('decoration')}
            >
              <PaintBrushBroad size={17} weight="duotone" />
              <div>
                <strong>Trang Trí Shop chuẩn Mall</strong>
                <span>Thiết kế 5 block &amp; xem trước trực tiếp</span>
              </div>
              <ArrowRight size={15} weight="bold" />
            </button>

            <button
              type="button"
              className="sc-quick-action-btn"
              onClick={() => onNavigateSection('marketing')}
            >
              <Ticket size={17} weight="duotone" />
              <div>
                <strong>Tạo Voucher kích cầu Shop</strong>
                <span>Tự đồng bộ cho AI Chatbot tư vấn</span>
              </div>
              <ArrowRight size={15} weight="bold" />
            </button>

            <button
              type="button"
              className="sc-quick-action-btn"
              onClick={() => onNavigateSection('reviews')}
            >
              <Sparkle size={17} weight="fill" />
              <div>
                <strong>Soạn nháp phản hồi khách hàng</strong>
                <span>Gợi ý câu trả lời tự động &amp; duyệt đăng</span>
              </div>
              <ArrowRight size={15} weight="bold" />
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
