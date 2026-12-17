import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Scales,
  ShieldCheck,
  ShieldWarning,
  ShoppingBag,
  Sparkle,
  Star,
  Storefront,
  Trash,
  TShirt,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  CATEGORY_LABELS,
  compareCatalogProducts,
  CompareProductColumnDto,
  fetchPublicCatalog,
  formatVnd,
  getProductImageUrl,
  ProductCompareResponseDto,
  PublicProductDto,
  SPRINT3_ASPECT_LABELS_VI,
  WilsonAspectScoreDto,
} from '../../services/catalogApi';
import { BuyerAiDrawer } from '../../components/BuyerAiDrawer';
import { MAX_COMPARE_PRODUCTS, useCompareSelection } from '../../utils/compareStore';
import '../../styles/buyer.css';

const COMPARE_PALETTE = [
  { stroke: '#2563eb', fill: 'rgba(37, 99, 235, 0.2)', labelBg: '#eff6ff', labelInk: '#1d4ed8' },
  { stroke: '#0284c7', fill: 'rgba(2, 132, 199, 0.2)', labelBg: '#f0f9ff', labelInk: '#0369a1' },
  { stroke: '#059669', fill: 'rgba(5, 150, 105, 0.2)', labelBg: '#ecfdf5', labelInk: '#047857' },
];

function OverlayCompareRadarSvg({
  axes,
  columns,
  focusedIdx,
  onFocusIdx,
}: {
  axes: string[];
  columns: CompareProductColumnDto[];
  focusedIdx: number | null;
  onFocusIdx: (idx: number | null) => void;
}) {
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 112;
  const levels = [25, 50, 75, 100];
  const n = axes.length;

  const pointAt = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  return (
    <div className="compare-radar-wrap">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="compare-radar-svg"
        role="img"
        aria-label="Biểu đồ Radar chồng lớp so sánh 7 khía cạnh"
      >
        {levels.map((lvl) => {
          const pts = axes
            .map((_, idx) => {
              const pt = pointAt(idx, lvl);
              return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke="#e4e4e7"
              strokeWidth={lvl === 100 ? 1.4 : 1}
              strokeDasharray={lvl === 100 ? undefined : '3 3'}
            />
          );
        })}

        {axes.map((asp, idx) => {
          const edge = pointAt(idx, 100);
          const labelPt = pointAt(idx, 127);
          const label = SPRINT3_ASPECT_LABELS_VI[asp] ?? asp;
          return (
            <g key={asp}>
              <line
                x1={cx}
                y1={cy}
                x2={edge.x}
                y2={edge.y}
                stroke="#e4e4e7"
                strokeWidth={1}
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="compare-radar-axis-text"
              >
                {label}
              </text>
            </g>
          );
        })}

        {columns.map((col, colIdx) => {
          const palette = COMPARE_PALETTE[colIdx % COMPARE_PALETTE.length];
          const isDimmed = focusedIdx !== null && focusedIdx !== colIdx;
          const coords = axes.map((asp, idx) => {
            const val = col.wilsonAspectScores[asp]?.wilsonScore ?? 0;
            return { asp, val, ...pointAt(idx, val) };
          });
          const polygonStr = coords
            .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
            .join(' ');

          return (
            <g
              key={col.product.id}
              style={{
                opacity: isDimmed ? 0.22 : 1,
                transition: 'opacity 180ms ease',
              }}
            >
              <polygon
                points={polygonStr}
                fill={palette.fill}
                stroke={palette.stroke}
                strokeWidth={focusedIdx === colIdx ? 3 : 2.2}
                strokeLinejoin="round"
              />
              {coords.map((pt) => (
                <circle
                  key={`${col.product.id}-${pt.asp}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={focusedIdx === colIdx ? 4.8 : 3.8}
                  fill={palette.stroke}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                >
                  <title>{`${col.product.name} · ${SPRINT3_ASPECT_LABELS_VI[pt.asp] ?? pt.asp}: ${pt.val}%`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>

      <div className="compare-radar-legend">
        {columns.map((col, colIdx) => {
          const palette = COMPARE_PALETTE[colIdx % COMPARE_PALETTE.length];
          const active = focusedIdx === colIdx;
          return (
            <button
              key={col.product.id}
              type="button"
              onMouseEnter={() => onFocusIdx(colIdx)}
              onMouseLeave={() => onFocusIdx(null)}
              onClick={() => onFocusIdx(active ? null : colIdx)}
              className={`compare-legend-pill ${active ? 'is-focused' : ''}`}
              style={{
                borderColor: palette.stroke,
                background: active ? palette.labelBg : '#ffffff',
                color: active ? palette.labelInk : '#18181b',
              }}
            >
              <span
                className="compare-legend-dot"
                style={{ backgroundColor: palette.stroke }}
                aria-hidden="true"
              />
              <span>{col.product.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ProductComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { items: storedItems, toggle, remove, clear, setList } =
    useCompareSelection();

  const [catalogProducts, setCatalogProducts] = useState<PublicProductDto[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareData, setCompareData] = useState<ProductCompareResponseDto | null>(
    null,
  );
  const [compareError, setCompareError] = useState<string | null>(null);
  const [focusedColIdx, setFocusedColIdx] = useState<number | null>(null);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  const idsFromQuery = useMemo(() => {
    const raw = searchParams.get('ids') ?? '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_COMPARE_PRODUCTS);
  }, [searchParams]);

  const activeIds = useMemo(() => {
    if (idsFromQuery.length > 0) return idsFromQuery;
    return storedItems.map((p) => p.id).slice(0, MAX_COMPARE_PRODUCTS);
  }, [idsFromQuery, storedItems]);

  // Load full catalog so user can add/swap items directly on `/compare`
  useEffect(() => {
    let cancelled = false;
    setLoadingCatalog(true);
    void fetchPublicCatalog().then((res) => {
      if (cancelled) return;
      setCatalogProducts(res.products);
      setLoadingCatalog(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep store & URL synced cleanly when opened via direct `/compare?ids=...` link
  useEffect(() => {
    if (idsFromQuery.length > 0 && catalogProducts.length > 0) {
      const matched = idsFromQuery
        .map((id) => catalogProducts.find((p) => p.id === id))
        .filter((p): p is PublicProductDto => Boolean(p));
      if (matched.length > 0) {
        setList(matched);
      }
    }
  }, [idsFromQuery, catalogProducts, setList]);

  useEffect(() => {
    if (activeIds.length < 2) {
      setCompareData(null);
      setCompareError(null);
      return;
    }

    let cancelled = false;
    setCompareLoading(true);
    setCompareError(null);

    void compareCatalogProducts(activeIds, catalogProducts).then((res) => {
      if (cancelled) return;
      setCompareLoading(false);
      if (res.ok) {
        setCompareData(res.data);
      } else {
        setCompareData(null);
        setCompareError(res.message);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeIds.join(','), catalogProducts]);

  const activeCategory = useMemo(() => {
    if (compareData?.category) return compareData.category;
    if (storedItems[0]) return storedItems[0].category;
    const firstMatch = catalogProducts.find((p) => p.id === activeIds[0]);
    return firstMatch?.category ?? null;
  }, [compareData, storedItems, catalogProducts, activeIds]);

  const candidateProducts = useMemo(() => {
    if (!activeCategory) return catalogProducts;
    return catalogProducts.filter((p) => p.category === activeCategory);
  }, [catalogProducts, activeCategory]);

  const syncIdsToUrl = (ids: string[]) => {
    if (ids.length === 0) {
      setSearchParams({});
    } else {
      setSearchParams({ ids: ids.join(',') });
    }
  };

  function handleToggleFromComparePage(product: PublicProductDto) {
    const res = toggle(product);
    setPickerNotice(res.message);
    if (res.ok) {
      const next =
        res.action === 'removed'
          ? activeIds.filter((id) => id !== product.id)
          : [...activeIds, product.id].slice(0, MAX_COMPARE_PRODUCTS);
      syncIdsToUrl(next);
    }
  }

  function handleRemoveColumn(productId: string) {
    remove(productId);
    const next = activeIds.filter((id) => id !== productId);
    syncIdsToUrl(next);
  }

  const bestPriceValue = useMemo(() => {
    if (!compareData || compareData.products.length === 0) return null;
    return Math.min(...compareData.products.map((p) => p.minPrice));
  }, [compareData]);

  const bestRatingValue = useMemo(() => {
    if (!compareData || compareData.products.length === 0) return null;
    return Math.max(...compareData.products.map((p) => p.trustWeightedRating));
  }, [compareData]);

  const bestTrustValue = useMemo(() => {
    if (!compareData || compareData.products.length === 0) return null;
    return Math.max(...compareData.products.map((p) => p.trustScorePercent));
  }, [compareData]);

  return (
    <div className="compare-shell">
      <header className="glass-header">
        <div className="container header-bar compare-header-bar">
          <div className="compare-header-left">
            <Link to="/" className="back-pill-btn">
              <ArrowLeft size={15} weight="bold" aria-hidden="true" />
              <span>Về Gian hàng</span>
            </Link>
            <div>
              <h1 className="orders-page-title">
                So Sánh Sản Phẩm ({activeIds.length}/{MAX_COMPARE_PRODUCTS})
              </h1>
              <span className="orders-page-sub hide-xs">
                {activeCategory
                  ? `Đang so sánh cùng ngành: ${CATEGORY_LABELS[activeCategory]} · Đánh giá 7 tiêu chí`
                  : 'Chọn 2–3 sản phẩm cùng ngành để so sánh chi tiết'}
              </span>
            </div>
          </div>

          <div className="header-actions">
            {activeIds.length > 0 && (
              <button
                type="button"
                className="nav-action-btn"
                onClick={() => {
                  clear();
                  setSearchParams({});
                  setCompareData(null);
                  setCompareError(null);
                }}
              >
                <Trash size={15} weight="regular" aria-hidden="true" />
                <span>Xóa tất cả</span>
              </button>
            )}
            <Link to="/" className="nav-action-btn">
              <ShoppingBag size={15} weight="duotone" aria-hidden="true" />
              <span>Tiếp tục mua sắm</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="container compare-main">
        {compareError && (
          <div className="buyer-inline-notice is-error" role="alert">
            <WarningCircle size={18} weight="fill" aria-hidden="true" />
            <span style={{ flex: 1 }}>{compareError}</span>
            <button
              type="button"
              className="clear-filters-link"
              onClick={() => {
                clear();
                setSearchParams({});
                setCompareError(null);
              }}
            >
              Đặt lại lựa chọn
            </button>
          </div>
        )}

        {pickerNotice && !compareError && (
          <div className="buyer-inline-notice is-ok" role="status">
            <Scales size={17} weight="fill" aria-hidden="true" />
            <span>{pickerNotice}</span>
          </div>
        )}

        {/* Active Compare Matrix & Overlay Radar */}
        {compareLoading ? (
          <div className="compare-loading-box">
            <div className="visual-spinner" aria-hidden="true" />
            <strong>Đang tổng hợp dữ liệu đánh giá &amp; so sánh chi tiết...</strong>
          </div>
        ) : compareData && compareData.products.length >= 2 ? (
          <>
            {compareData.source === 'preview' && (
              <div className="buyer-inline-notice is-warn" role="status">
                <WarningCircle size={17} weight="fill" aria-hidden="true" />
                <span>
                  Đang hiển thị dữ liệu so sánh nhanh từ đánh giá khách hàng của sản phẩm.
                </span>
              </div>
            )}

            {/* Top Split: Overlay Radar SVG + Tư vấn Zendo */}
            <section className="compare-hero-grid">
              <div className="compare-card">
                <div className="compare-card-head">
                  <h2>Biểu Đồ So Sánh Chi Tiết</h2>
                  <span className="compare-cat-chip">
                    {CATEGORY_LABELS[compareData.category]} · 7 tiêu chí chính
                  </span>
                </div>
                <OverlayCompareRadarSvg
                  axes={compareData.radarAxes}
                  columns={compareData.products}
                  focusedIdx={focusedColIdx}
                  onFocusIdx={setFocusedColIdx}
                />
              </div>

              <div className="compare-verdict-card">
                <div className="compare-verdict-badge">
                  <Sparkle size={15} weight="fill" aria-hidden="true" />
                  <span>
                    {compareData.source === 'api'
                      ? 'Gợi Ý Từ Trợ Lý MIXI'
                      : 'Tổng Hợp Gợi Ý Chọn Mua'}
                  </span>
                </div>

                <h2 className="compare-verdict-title">
                  Nên chọn sản phẩm nào trong {compareData.products.length} ứng viên?
                </h2>

                <p className="compare-verdict-text">{compareData.aiVerdict}</p>

                {compareData.aiHighlights.length > 0 && (
                  <ul className="compare-highlights-list">
                    {compareData.aiHighlights.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}

                <div className="compare-verdict-footer">
                  <span>
                    <ShieldCheck size={15} weight="fill" aria-hidden="true" />
                    <span>
                      Chỉ số tổng hợp từ đánh giá xác thực của khách đã mua hàng
                    </span>
                  </span>
                  {compareData.category === 'FASHION' &&
                    compareData.products.length >= 2 && (
                      <button
                        type="button"
                        className="compare-tryon-btn"
                        onClick={() => {
                          const ids = compareData.products
                            .slice(0, 2)
                            .map((col) => col.product.id)
                            .join(',');
                          navigate(`/try-on?mode=COMPARE_AB&ids=${encodeURIComponent(ids)}`);
                        }}
                      >
                        <TShirt size={16} weight="duotone" aria-hidden="true" />
                        <span>So sánh mặc thử A vs B bằng AI</span>
                      </button>
                    )}
                </div>
              </div>
            </section>

            {/* Side-by-Side Comparison Matrix Table */}
            <section className="compare-matrix-card" aria-label="Bảng đối chiếu chi tiết">
              <div className="compare-table-scroll">
                <table className="compare-matrix-table">
                  <thead>
                    <tr>
                      <th scope="col" className="compare-metric-col">
                        Tiêu chí đối chiếu
                      </th>
                      {compareData.products.map((col, idx) => {
                        const palette = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                        return (
                          <th key={col.product.id} scope="col" className="compare-item-col">
                            <div className="compare-col-head">
                              <span
                                className="compare-col-stripe"
                                style={{ backgroundColor: palette.stroke }}
                                aria-hidden="true"
                              />
                              <button
                                type="button"
                                className="compare-col-remove"
                                onClick={() => handleRemoveColumn(col.product.id)}
                              >
                                Bỏ
                              </button>
                              <Link
                                to={`/products/${col.product.id}`}
                                state={{ product: col.product }}
                                className="compare-col-img-link"
                              >
                                <img
                                  src={getProductImageUrl(col.product)}
                                  alt={col.product.name}
                                />
                              </Link>
                              <Link
                                to={`/products/${col.product.id}`}
                                state={{ product: col.product }}
                                className="compare-col-name"
                              >
                                {col.product.name}
                              </Link>
                              <span className="compare-col-shop">
                                <Storefront size={12} weight="regular" aria-hidden="true" />
                                <span>{col.product.shopName}</span>
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody>
                    <tr>
                      <th scope="row">Khoảng giá mở bán</th>
                      {compareData.products.map((col) => {
                        const isBest =
                          bestPriceValue !== null && col.minPrice === bestPriceValue;
                        return (
                          <td key={col.product.id}>
                            <strong className="compare-price-val">
                              {col.minPrice === col.maxPrice
                                ? formatVnd(col.minPrice)
                                : `${formatVnd(col.minPrice)} – ${formatVnd(col.maxPrice)}`}
                            </strong>
                            {isBest && (
                              <span className="compare-winner-tag is-price">Giá tốt nhất</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    <tr>
                      <th scope="row">Sao thực (Bayesian + Time-Decay)</th>
                      {compareData.products.map((col) => {
                        const isBest =
                          bestRatingValue !== null &&
                          bestRatingValue > 0 &&
                          col.trustWeightedRating === bestRatingValue;
                        return (
                          <td key={col.product.id}>
                            <span className="compare-star-val">
                              <Star size={14} weight="fill" aria-hidden="true" />
                              <strong>
                                {col.reviewCount > 0
                                  ? `${col.trustWeightedRating.toFixed(2)}★`
                                  : 'Chưa có đánh giá'}
                              </strong>
                              <small>({col.reviewCount} lượt)</small>
                            </span>
                            {isBest && (
                              <span className="compare-winner-tag is-rating">Sao cao nhất</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    <tr>
                      <th scope="row">Độ tin cậy Đánh giá (AI Trust Score)</th>
                      {compareData.products.map((col) => {
                        const isBest =
                          bestTrustValue !== null && col.trustScorePercent === bestTrustValue;
                        return (
                          <td key={col.product.id}>
                            <span className="compare-trust-pill">
                              <ShieldCheck size={14} weight="fill" aria-hidden="true" />
                              <strong>{col.trustScorePercent}%</strong>
                            </span>
                            {isBest && (
                              <span className="compare-winner-tag is-trust">Tin cậy nhất</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    <tr>
                      <th scope="row">Lưu ý chọn phân loại</th>
                      {compareData.products.map((col) => {
                        const warn = col.skuShield.status === 'WARNING';
                        return (
                          <td key={col.product.id}>
                            <div
                              className={`compare-shield-pill ${
                                warn ? 'is-warning' : 'is-safe'
                              }`}
                            >
                              {warn ? (
                                <ShieldWarning size={15} weight="fill" aria-hidden="true" />
                              ) : (
                                <ShieldCheck size={15} weight="fill" aria-hidden="true" />
                              )}
                              <div>
                                <strong>{warn ? 'Cần lưu ý khi chọn' : 'An toàn'}</strong>
                                <p>{col.skuShield.title}</p>
                              </div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>

                    <tr>
                      <th scope="row">Tồn kho sẵn sàng</th>
                      {compareData.products.map((col) => (
                        <td key={col.product.id}>
                          <strong>{col.totalStock} sản phẩm</strong> ({col.product.variants.length}{' '}
                          phân loại)
                        </td>
                      ))}
                    </tr>

                    {compareData.radarAxes.map((axis) => (
                      <tr key={axis}>
                        <th scope="row">
                          {SPRINT3_ASPECT_LABELS_VI[axis] ?? axis}
                        </th>
                        {compareData.products.map((col, idx) => {
                          const score: WilsonAspectScoreDto =
                            col.wilsonAspectScores[axis] ?? {
                              wilsonScore: 0,
                              positive: 0,
                              neutral: 0,
                              negative: 0,
                            };
                          const palette = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                          return (
                            <td key={col.product.id}>
                              <div className="compare-axis-cell">
                                <div className="compare-axis-bar">
                                  <span
                                    style={{
                                      width: `${Math.min(100, score.wilsonScore)}%`,
                                      backgroundColor: palette.stroke,
                                    }}
                                  />
                                </div>
                                <span className="compare-axis-num">
                                  {score.wilsonScore.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    <tr>
                      <th scope="row">Chính sách &amp; Khuyến mãi</th>
                      {compareData.products.map((col) => (
                        <td key={col.product.id} className="compare-policy-cell">
                          {col.product.policyAndPromotions}
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <th scope="row">Hành động</th>
                      {compareData.products.map((col) => (
                        <td key={col.product.id}>
                          <button
                            type="button"
                            className="btn-primary-dark is-sm"
                            onClick={() =>
                              navigate(`/products/${col.product.id}`, {
                                state: { product: col.product },
                              })
                            }
                          >
                            <span>Xem chi tiết &amp; Đặt mua</span>
                            <ArrowRight size={14} weight="bold" aria-hidden="true" />
                          </button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          <section className="compare-empty-hero">
            <Scales size={42} weight="duotone" aria-hidden="true" />
            <h2>Chọn 2–3 sản phẩm cùng ngành để mở Bàn cân AI</h2>
            <p>
              Hiện bạn đang chọn <strong>{activeIds.length}</strong> sản phẩm. Bàn cân AI Đối Đầu
              yêu cầu tối thiểu <strong>2 sản phẩm cùng ngành hàng</strong> (Thời trang, Son môi
              hoặc Skincare) để 7 trục Radar khớp chuẩn.
            </p>
          </section>
        )}

        {/* Quick Candidate Picker (Locked to active category when >= 1 selected) */}
        <section className="compare-picker-section">
          <div className="compare-picker-head">
            <div>
              <h3>
                {activeCategory
                  ? `Thêm / Đổi sản phẩm ngành ${CATEGORY_LABELS[activeCategory]}`
                  : 'Chọn nhanh sản phẩm để đưa lên Bàn cân AI'}
              </h3>
              <p>
                Tối đa 3 sản phẩm cùng ngành · Bấm vào thẻ để thêm hoặc bỏ khỏi danh sách so sánh.
              </p>
            </div>
            {activeCategory && (
              <button
                type="button"
                className="btn-outline is-sm"
                onClick={() => {
                  clear();
                  setSearchParams({});
                  setPickerNotice('Đã mở khóa ngành hàng. Bạn có thể chọn bất kỳ ngành nào mới.');
                }}
              >
                Đổi ngành khác
              </button>
            )}
          </div>

          {loadingCatalog ? (
            <p className="helper-note">Đang tải danh sách sản phẩm...</p>
          ) : (
            <div className="compare-picker-grid">
              {candidateProducts.map((item) => {
                const chosen = activeIds.includes(item.id);
                const minPrice =
                  item.variants.length > 0
                    ? Math.min(...item.variants.map((v) => v.sellingPrice))
                    : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={chosen}
                    className={`compare-pick-card ${chosen ? 'is-chosen' : ''}`}
                    onClick={() => handleToggleFromComparePage(item)}
                  >
                    <img src={getProductImageUrl(item)} alt="" />
                    <div className="compare-pick-body">
                      <span className="compare-pick-cat">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <strong>{item.name}</strong>
                      <span className="compare-pick-price">{formatVnd(minPrice)}</span>
                    </div>
                    <span className="compare-pick-check">
                      {chosen ? (
                        <Check size={15} weight="bold" aria-hidden="true" />
                      ) : (
                        <Plus size={15} weight="bold" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <BuyerAiDrawer
        open={aiDrawerOpen}
        onOpen={() => setAiDrawerOpen(true)}
        onClose={() => setAiDrawerOpen(false)}
        activeShop={null}
        focusedProduct={null}
      />
    </div>
  );
}
