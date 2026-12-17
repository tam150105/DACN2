import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Clock,
  Coin,
  Fire,
  Info,
  Package,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  ConfidenceLevel,
  fetchSellerAiInventory,
  InventorySkuForecastDto,
  QuadrantBucket,
  SellerAiInventoryResponseDto,
  SellerProductDto,
  SellerShopDto,
  simulateInventoryWhatIf,
  WhatIfSimulationResponseDto,
} from '../../services/sellerApi';
import { SellerOrderDto } from '../../services/sellerOrderApi';

interface SellerAiInventoryTabProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  orders: SellerOrderDto[];
  onOpenListingDoctor?: () => void;
  onOpenPlaybookCenter?: () => void;
}

const CONFIDENCE_META: Record<ConfidenceLevel, { label: string; cls: string }> = {
  HIGH: { label: 'Cao', cls: 'is-high' },
  MEDIUM: { label: 'Trung bình', cls: 'is-medium' },
  LOW: { label: 'Thấp (Ít dữ liệu)', cls: 'is-low' },
};

const QUADRANT_META: Record<
  QuadrantBucket,
  { label: string; short: string; tone: string }
> = {
  RESTOCK_URGENT: {
    label: 'Nhập gấp (Đe dọa đứt kho)',
    short: 'Nhập gấp',
    tone: 'is-danger',
  },
  QUALITY_FREEZE: {
    label: 'Dừng nhập do tăng review chê',
    short: 'Dừng nhập · Lỗi SKUs',
    tone: 'is-amber',
  },
  HIGH_QUALITY_OVERSTOCK: {
    label: 'Hàng tốt chôn vốn (Cần đẩy)',
    short: 'Hàng tốt chôn vốn',
    tone: 'is-indigo',
  },
  EXPIRY_CLEARANCE: {
    label: 'Cận Date Mỹ phẩm (< 90 ngày)',
    short: 'Cận Date FEFO',
    tone: 'is-orange',
  },
  COLD_START_WATCH: {
    label: 'Ít dữ liệu (Cold-Start)',
    short: 'Ít dữ liệu',
    tone: 'is-muted',
  },
  STABLE: {
    label: 'Ổn định (An toàn)',
    short: 'Ổn định',
    tone: 'is-ok',
  },
};

function WhatIfP10P90Chart({
  series,
  leadTimeDays,
}: {
  series: WhatIfSimulationResponseDto['series'];
  leadTimeDays: number;
}) {
  const width = 680;
  const height = 228;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxStock = Math.max(
    10,
    ...series.map((s) => Math.max(s.stockBaseline, s.stockP90)),
  );
  const count = Math.max(1, series.length - 1);
  const toX = (idx: number) => padL + (idx / count) * plotW;
  const toY = (val: number) => padT + plotH - (val / maxStock) * plotH;

  const p90Top = series.map((s, idx) => `${toX(idx).toFixed(1)},${toY(s.stockP90).toFixed(1)}`);
  const p10Bot = [...series]
    .reverse()
    .map((s, rIdx) => {
      const idx = series.length - 1 - rIdx;
      return `${toX(idx).toFixed(1)},${toY(s.stockP10).toFixed(1)}`;
    });
  const bandPoints = [...p90Top, ...p10Bot].join(' ');

  const basePts = series
    .map((s, idx) => `${toX(idx).toFixed(1)},${toY(s.stockBaseline).toFixed(1)}`)
    .join(' ');
  const p50Pts = series
    .map((s, idx) => `${toX(idx).toFixed(1)},${toY(s.stockP50).toFixed(1)}`)
    .join(' ');

  const leadIdx = series.findIndex((s) => s.dayOffset >= leadTimeDays);
  const leadX = leadIdx >= 0 ? toX(leadIdx) : null;

  return (
    <div className="sc-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="sc-chart-svg"
        role="img"
        aria-label="Biểu đồ giả lập What-If dải P10 đến P90"
      >
        {[0, 0.5, 1].map((r) => {
          const y = padT + plotH * (1 - r);
          return (
            <g key={r}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {Math.round(maxStock * r)}
              </text>
            </g>
          );
        })}

        {leadX !== null && (
          <g>
            <line
              x1={leadX}
              y1={padT}
              x2={leadX}
              y2={padT + plotH}
              stroke="#f59e0b"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <text
              x={leadX + 4}
              y={padT + 12}
              fontSize="10"
              fontWeight="700"
              fill="#b45309"
            >
              Hàng về (+{leadTimeDays}N)
            </text>
          </g>
        )}

        {series.length > 1 && (
          <polygon points={bandPoints} fill="rgba(225, 29, 72, 0.14)" />
        )}

        <polyline
          fill="none"
          stroke="#64748b"
          strokeWidth={2}
          strokeDasharray="5 4"
          points={basePts}
        />

        <polyline
          fill="none"
          stroke="#2563eb"
          strokeWidth={2.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={p50Pts}
        />

        {series.map((s, idx) => {
          const show =
            idx === 0 ||
            idx === series.length - 1 ||
            idx % Math.max(1, Math.floor(series.length / 6)) === 0;
          if (!show) return null;
          return (
            <text
              key={s.dayOffset}
              x={toX(idx)}
              y={height - 10}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
            >
              {s.dateLabel}
            </text>
          );
        })}
      </svg>

      <div className="sc-whatif-legend">
        <span>
          <i className="sw-line is-base" /> Tồn hiện tại
        </span>
        <span>
          <i className="sw-line is-p50" /> Mức dự báo trung bình
        </span>
        <span>
          <i className="sw-band" /> Khoảng dao động dự kiến
        </span>
      </div>
    </div>
  );
}

export function SellerAiInventoryTab({
  token,
  shop,
  products,
  orders,
  onOpenListingDoctor,
  onOpenPlaybookCenter,
}: SellerAiInventoryTabProps) {
  const [days, setDays] = useState<14 | 30>(30);
  const [budgetInput, setBudgetInput] = useState<string>('8000000');
  const [leadTimeDays, setLeadTimeDays] = useState<number>(7);
  const [quadrantFilter, setQuadrantFilter] = useState<'ALL' | QuadrantBucket>('ALL');

  const [inventoryData, setInventoryData] = useState<SellerAiInventoryResponseDto | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // What-If Simulator State
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id ?? '',
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [simResult, setSimResult] = useState<WhatIfSimulationResponseDto | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  const parsedBudget = useMemo(() => {
    const trimmed = budgetInput.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }, [budgetInput]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchSellerAiInventory(
        token,
        { days, budgetVnd: parsedBudget, leadTimeDays },
        { shop, products, orders },
      );
      setInventoryData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không tải được dữ liệu Tồn kho AI.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, days, parsedBudget, leadTimeDays, shop, products, orders]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
      setSelectedVariantId(products[0].variants[0]?.id ?? '');
    }
  }, [products, selectedProductId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0] ?? null,
    [products, selectedProductId],
  );

  useEffect(() => {
    if (!selectedProduct) return;
    let cancelled = false;
    setSimBusy(true);
    const timer = setTimeout(() => {
      void simulateInventoryWhatIf(
        token,
        {
          shopId: shop?.id,
          productId: selectedProduct.id,
          variantId: selectedVariantId || selectedProduct.variants[0]?.id || null,
          discountPercent,
          leadTimeDays,
          horizonDays: 21,
        },
        { shop, products, orders },
      )
        .then((res) => {
          if (!cancelled) setSimResult(res);
        })
        .finally(() => {
          if (!cancelled) setSimBusy(false);
        });
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, shop, products, orders, selectedProduct, selectedVariantId, discountPercent, leadTimeDays]);

  const filteredItems = useMemo(() => {
    const list = inventoryData?.items ?? [];
    if (quadrantFilter === 'ALL') return list;
    return list.filter((i) => i.quadrant === quadrantFilter);
  }, [inventoryData, quadrantFilter]);

  function handleSelectRowForSim(item: InventorySkuForecastDto) {
    setSelectedProductId(item.productId);
    setSelectedVariantId(item.variantId);
  }

  return (
    <div className="sc-stack-col">
      {errorMsg && (
        <div className="sc-alert is-err" role="status">
          <WarningCircle size={17} weight="fill" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top Controls & Capital Cap Card (`D-050`) */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h2>Quản lý Tồn kho thông minh (Hàng mới, Ngân sách &amp; Cận hạn sử dụng)</h2>
            <p>
              Ước tính số ngày hết hàng &amp; xu hướng đánh giá theo dữ liệu bán hàng thực tế
            </p>
          </div>
          <div className="sc-days-switch" role="group" aria-label="Kỳ phân tích">
            <button
              type="button"
              className={days === 14 ? 'is-active' : ''}
              onClick={() => setDays(14)}
            >
              14 ngày
            </button>
            <button
              type="button"
              className={days === 30 ? 'is-active' : ''}
              onClick={() => setDays(30)}
            >
              30 ngày
            </button>
          </div>
        </div>

        <div className="sc-inv-controls-grid">
          <div className="sc-field">
            <label htmlFor="inv-budget-cap">
              <Coin size={14} weight="duotone" /> Ngân sách vốn nhập hàng tối đa (VNĐ)
            </label>
            <input
              id="inv-budget-cap"
              type="number"
              min={0}
              step={100000}
              className="sc-input"
              placeholder="Để trống nếu không giới hạn vốn..."
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
            />
          </div>

          <div className="sc-field">
            <label htmlFor="inv-lead-time">
              <Clock size={14} weight="duotone" /> Thời gian xưởng giao (Lead Time: {leadTimeDays} ngày)
            </label>
            <input
              id="inv-lead-time"
              type="range"
              min={1}
              max={45}
              value={leadTimeDays}
              onChange={(e) => setLeadTimeDays(Number(e.target.value))}
            />
          </div>

          <div className="sc-inv-capital-summary">
            <div>
              <span>Tổng vốn đề xuất</span>
              <strong>{formatVnd(inventoryData?.totalSuggestedCapitalVnd ?? 0)}</strong>
            </div>
            <div>
              <span>Phân bổ dưới trần vốn</span>
              <strong className="is-rose">
                {formatVnd(inventoryData?.allocatedCapitalVnd ?? 0)}
              </strong>
            </div>
            <button
              type="button"
              className="seller-refresh-btn"
              disabled={loading}
              onClick={() => void loadInventory()}
            >
              <ArrowClockwise size={14} weight="bold" />
              {loading ? 'Đang tính...' : 'Tính lại'}
            </button>
          </div>
        </div>

        {/* 4-Quadrant Matrix Filter Cards + Special FEFO/Cold-Start Pills */}
        {inventoryData && (
          <div className="sc-inv-matrix-grid">
            <button
              type="button"
              className={`sc-inv-quad-card is-danger ${
                quadrantFilter === 'RESTOCK_URGENT' ? 'is-selected' : ''
              }`}
              onClick={() =>
                setQuadrantFilter((prev) =>
                  prev === 'RESTOCK_URGENT' ? 'ALL' : 'RESTOCK_URGENT',
                )
              }
            >
              <span className="sc-inv-quad-kicker">
                <Fire size={14} weight="fill" /> Ô 1 · Nhập gấp
              </span>
              <strong>{inventoryData.summaryCounts.restockUrgent} SKU</strong>
              <small>Chạm ngưỡng lead time {leadTimeDays}N</small>
            </button>

            <button
              type="button"
              className={`sc-inv-quad-card is-amber ${
                quadrantFilter === 'QUALITY_FREEZE' ? 'is-selected' : ''
              }`}
              onClick={() =>
                setQuadrantFilter((prev) =>
                  prev === 'QUALITY_FREEZE' ? 'ALL' : 'QUALITY_FREEZE',
                )
              }
            >
              <span className="sc-inv-quad-kicker">
                <ShieldWarning size={14} weight="fill" /> Ô 2 · Dừng nhập (Review chê)
              </span>
              <strong>{inventoryData.summaryCounts.qualityFreeze} SKU</strong>
              <small>Chặn nhập để sửa mô tả / size trước</small>
            </button>

            <button
              type="button"
              className={`sc-inv-quad-card is-indigo ${
                quadrantFilter === 'HIGH_QUALITY_OVERSTOCK' ? 'is-selected' : ''
              }`}
              onClick={() =>
                setQuadrantFilter((prev) =>
                  prev === 'HIGH_QUALITY_OVERSTOCK' ? 'ALL' : 'HIGH_QUALITY_OVERSTOCK',
                )
              }
            >
              <span className="sc-inv-quad-kicker">
                <Package size={14} weight="duotone" /> Ô 3 · Hàng tốt chôn vốn
              </span>
              <strong>{inventoryData.summaryCounts.highQualityOverstock} phân loại</strong>
              <small>Đưa vào chiến dịch xả tồn</small>
            </button>

            <button
              type="button"
              className={`sc-inv-quad-card is-ok ${
                quadrantFilter === 'STABLE' ? 'is-selected' : ''
              }`}
              onClick={() =>
                setQuadrantFilter((prev) => (prev === 'STABLE' ? 'ALL' : 'STABLE'))
              }
            >
              <span className="sc-inv-quad-kicker">
                <CheckCircle size={14} weight="fill" /> Ô 4 · Ổn định
              </span>
              <strong>{inventoryData.summaryCounts.stable} SKU</strong>
              <small>Dòng chảy hàng hóa an toàn</small>
            </button>
          </div>
        )}

        {inventoryData && (
          <div className="seller-filter-pills" style={{ marginTop: 10 }}>
            <button
              type="button"
              className={`seller-filter-pill ${quadrantFilter === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setQuadrantFilter('ALL')}
            >
              <span>Tất cả SKU</span>
              <span className="seller-filter-count">{inventoryData.items.length}</span>
            </button>
            <button
              type="button"
              className={`seller-filter-pill ${
                quadrantFilter === 'EXPIRY_CLEARANCE' ? 'is-active' : ''
              }`}
              onClick={() => setQuadrantFilter('EXPIRY_CLEARANCE')}
            >
              <span>Cận Date (&lt; 90 ngày)</span>
              <span className="seller-filter-count">
                {inventoryData.summaryCounts.expiryClearance}
              </span>
            </button>
            <button
              type="button"
              className={`seller-filter-pill ${
                quadrantFilter === 'COLD_START_WATCH' ? 'is-active' : ''
              }`}
              onClick={() => setQuadrantFilter('COLD_START_WATCH')}
            >
              <span>Sản phẩm mới (Ít dữ liệu)</span>
              <span className="seller-filter-count">
                {inventoryData.summaryCounts.coldStartWatch}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* SKU Allocation Table */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h3>Bảng Phân Tích Tồn Kho &amp; Phân Bổ Vốn Theo Biến Thể SKU</h3>
            <p>Bấm vào từng dòng SKU để mô phỏng ngay trên thanh trượt What-If bên dưới</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onOpenListingDoctor && (
              <button
                type="button"
                className="seller-refresh-btn"
                onClick={onOpenListingDoctor}
              >
                Mở Bác sĩ Listing (Khu B)
              </button>
            )}
            {onOpenPlaybookCenter && (
              <button
                type="button"
                className="seller-btn-dark"
                onClick={onOpenPlaybookCenter}
              >
                Lập Kế hoạch Xả Tồn
              </button>
            )}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <p className="sc-muted-text">Không có SKU nào khớp bộ lọc hiện tại.</p>
        ) : (
          <div className="sc-table-scroll">
            <table className="sc-table">
              <thead>
                <tr>
                  <th>Sản phẩm / SKU</th>
                  <th>Tồn · Tốc độ</th>
                  <th>Cạn kho · Cảm xúc</th>
                  <th>Nhãn Rủi ro &amp; Tin cậy</th>
                  <th>SL Đề xuất</th>
                  <th>Phân bổ dưới trần</th>
                  <th>Ước tính vốn</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => {
                  const qMeta = QUADRANT_META[item.quadrant];
                  const cMeta = CONFIDENCE_META[item.confidenceLevel];
                  const isSimTarget = selectedVariantId === item.variantId;
                  return (
                    <tr
                      key={item.variantId}
                      className={isSimTarget ? 'is-row-selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => handleSelectRowForSim(item)}
                    >
                      <td>
                        <div className="sc-inv-prod-cell">
                          {item.productImageUrl ? (
                            <img src={item.productImageUrl} alt="" />
                          ) : (
                            <span className="sc-prod-thumb-ph">
                              <Package size={16} />
                            </span>
                          )}
                          <div>
                            <strong>{item.productName}</strong>
                            <span>
                              <code>{item.skuCode}</code> ·{' '}
                              {Object.values(item.attributes ?? {}).join(' / ')}
                            </span>
                            <small className="sc-muted-text">{item.actionSummary}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <strong>{item.currentStock} sp</strong>
                        <br />
                        <span className="sc-muted-text">{item.dailyVelocity} sp/ngày</span>
                      </td>

                      <td>
                        <strong>
                          {item.daysToStockout !== null ? `${item.daysToStockout}N` : '∞'}
                        </strong>
                        <br />
                        <span
                          className={
                            item.sentimentDelta < 0 ? 'sc-text-danger' : 'sc-text-ok'
                          }
                        >
                          Δ {item.sentimentDelta >= 0 ? `+${item.sentimentDelta}` : item.sentimentDelta}
                        </span>
                      </td>

                      <td>
                        <div className="sc-badges-stack">
                          <span className={`sc-inv-pill ${qMeta.tone}`}>{qMeta.short}</span>
                          <span className={`sc-conf-pill ${cMeta.cls}`}>
                            Độ tin cậy: {cMeta.label}
                          </span>
                          {item.coldStartNote && (
                            <span
                              className="sc-coldstart-badge"
                              title={item.coldStartNote}
                            >
                              Sản phẩm mới (Ít dữ liệu)
                            </span>
                          )}
                          {item.isNearExpiryFefo && (
                            <span className="sc-fefo-badge">
                              Cận Date ({item.daysUntilExpiry}N · {item.batchCode})
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <strong>{item.recommendedReorderQty} sp</strong>
                      </td>

                      <td>
                        <strong className="is-rose">
                          {item.allocatedUnderBudgetQty} sp
                        </strong>
                      </td>

                      <td>{formatVnd(item.estimatedReorderCostVnd)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* What-If Simulator with P10-P90 Band (`S5-M2`) */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h2>
              <SlidersHorizontal size={18} weight="duotone" color="#2563eb" /> Thử Kịch Bản
              Giảm Giá &amp; Dự Báo Tồn Kho
            </h2>
            <p>
              Kéo thử mức giảm giá &amp; thời gian xưởng giao để thấy ngay ngày đứt hàng, dải
              dao động và SKU đủ điều kiện
            </p>
          </div>
          {simBusy && <span className="sc-soft-badge">Đang mô phỏng...</span>}
        </div>

        <div className="sc-whatif-controls">
          <div className="sc-field">
            <label htmlFor="whatif-prod-sel">Sản phẩm mô phỏng</label>
            <select
              id="whatif-prod-sel"
              className="sc-input"
              value={selectedProduct?.id ?? ''}
              onChange={(e) => {
                const nextP = products.find((p) => p.id === e.target.value);
                setSelectedProductId(e.target.value);
                setSelectedVariantId(nextP?.variants[0]?.id ?? '');
              }}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sc-field">
            <label htmlFor="whatif-disc-slider">
              Giả lập Giảm giá: <strong>{discountPercent}%</strong> (Trần an toàn 30%)
            </label>
            <input
              id="whatif-disc-slider"
              type="range"
              min={0}
              max={30}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Number(e.target.value))}
            />
          </div>

          <div className="sc-field">
            <label htmlFor="whatif-lead-slider">
              Thời gian xưởng giao: <strong>{leadTimeDays} ngày</strong> (1 → 45N)
            </label>
            <input
              id="whatif-lead-slider"
              type="range"
              min={1}
              max={45}
              value={leadTimeDays}
              onChange={(e) => setLeadTimeDays(Number(e.target.value))}
            />
          </div>
        </div>

        {simResult && (
          <div className="sc-whatif-body">
            <WhatIfP10P90Chart series={simResult.series} leadTimeDays={leadTimeDays} />

            <div className="sc-whatif-side">
              <div className="sc-whatif-kpis">
                <div>
                  <span>Hệ số co giãn cầu</span>
                  <strong>{simResult.elasticityUsed}</strong>
                </div>
                <div>
                  <span>Tốc độ bán mới</span>
                  <strong>×{simResult.projectedVelocityMultiplier}</strong>
                </div>
                <div>
                  <span>Ngày cạn kho P50</span>
                  <strong>
                    {simResult.simulatedStockoutDayP50 !== null
                      ? `Ngày +${simResult.simulatedStockoutDayP50}`
                      : '> 21 ngày'}
                  </strong>
                </div>
                <div>
                  <span>Rủi ro hụt doanh thu</span>
                  <strong className={simResult.missedRevenueRiskVnd > 0 ? 'is-rose' : ''}>
                    {formatVnd(simResult.missedRevenueRiskVnd)}
                  </strong>
                </div>
              </div>

              <div className="sc-info-banner">
                <Info size={17} weight="fill" />
                <div>
                  <strong>Lời khuyên What-If AI:</strong> {simResult.smartAdvice}
                  <div className="sc-muted-text" style={{ marginTop: 4 }}>
                    <ShieldCheck size={13} weight="fill" /> {simResult.confidenceReason} ·{' '}
                    SKU đủ tồn áp dụng ({simResult.eligibleOverstockVariants.length}):{' '}
                    {simResult.eligibleOverstockVariants.join(', ') || 'Chưa có'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
