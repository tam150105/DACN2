import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Eye,
  Flame,
  LockKey,
  Package,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Star,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  ActionProposalsListResponseDto,
  CompetitiveRadarResponseDto,
  fetchSellerBenchmarkRadar,
  fetchSellerListingDoctor,
  SellerListingDoctorResponseDto,
  SellerProductDto,
  SellerReviewItemDto,
  SellerShopDto,
} from '../../services/sellerApi';
import { SellerOrderDto } from '../../services/sellerOrderApi';
import { SellerActionCenter } from './SellerActionCenter';

export type OptimizerArea = 'KHU_A' | 'KHU_B' | 'KHU_C';

interface SellerAiOptimizerTabProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  orders: SellerOrderDto[];
  reviews: SellerReviewItemDto[];
  initialArea?: OptimizerArea;
  initialProposalsData?: ActionProposalsListResponseDto | null;
  onProposalsUpdated?: (data: ActionProposalsListResponseDto) => void;
  onJumpReviews?: () => void;
}

function DualLayer17AspectRadar({
  axes,
  showIndustryLayer,
}: {
  axes: CompetitiveRadarResponseDto['axes'];
  showIndustryLayer: boolean;
}) {
  const size = 440;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 148;
  const count = Math.max(3, axes.length);

  const pointAt = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      angle,
    };
  };

  const shopPolygon = axes
    .map((a, idx) => {
      const p = pointAt(idx, a.shopScorePercent);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const industryPolygon = showIndustryLayer
    ? axes
        .map((a, idx) => {
          const p = pointAt(idx, a.categoryAvgPercent ?? 70);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  return (
    <div className="sc-radar-svg-wrap">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="sc-radar-svg"
        role="img"
        aria-label="Biểu đồ Radar Đối chuẩn Ngành 17 khía cạnh"
      >
        {[25, 50, 75, 100].map((ring) => {
          const ringPts = axes
            .map((_, idx) => {
              const p = pointAt(idx, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={ringPts}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={1}
            />
          );
        })}

        {axes.map((ax, idx) => {
          const outer = pointAt(idx, 100);
          const lblPos = pointAt(idx, 118);
          const anchor =
            Math.abs(Math.cos(outer.angle)) < 0.22
              ? 'middle'
              : Math.cos(outer.angle) > 0
                ? 'start'
                : 'end';
          return (
            <g key={ax.aspect}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text
                x={lblPos.x}
                y={lblPos.y + 3}
                textAnchor={anchor}
                fontSize="9.5"
                fontWeight="600"
                fill="#334155"
              >
                {ax.labelVi}
              </text>
            </g>
          );
        })}

        {showIndustryLayer && industryPolygon && (
          <polygon
            points={industryPolygon}
            fill="rgba(100, 116, 139, 0.14)"
            stroke="#64748b"
            strokeWidth={2}
            strokeDasharray="5 4"
          />
        )}

        <polygon
          points={shopPolygon}
          fill="rgba(37, 99, 235, 0.20)"
          stroke="#2563eb"
          strokeWidth={2.75}
        />
      </svg>

      <div className="sc-whatif-legend">
        <span>
          <i className="sw-line is-p50" /> Shop của bạn (Đậm)
        </span>
        {showIndustryLayer ? (
          <span>
            <i className="sw-line is-base" /> Trung bình Ngành trên sàn (Nét đứt)
          </span>
        ) : (
          <span className="sc-muted-text">
            <LockKey size={13} weight="fill" /> Đường ngành đang tạm ẩn để bảo mật dữ liệu shop
          </span>
        )}
      </div>
    </div>
  );
}

export function SellerAiOptimizerTab({
  token,
  shop,
  products,
  orders,
  reviews,
  initialArea = 'KHU_A',
  initialProposalsData = null,
  onProposalsUpdated,
  onJumpReviews,
}: SellerAiOptimizerTabProps) {
  const [area, setArea] = useState<OptimizerArea>(initialArea);

  const [radar, setRadar] = useState<CompetitiveRadarResponseDto | null>(null);
  const [doctorData, setDoctorData] = useState<SellerListingDoctorResponseDto | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  // Khu B hard-spec confirmation checkboxes (`D-051`) & approved preview state
  const [confirmedSpecs, setConfirmedSpecs] = useState<Record<string, boolean>>({});
  const [approvedDocIds, setApprovedDocIds] = useState<Record<string, boolean>>({});
  const [docNotice, setDocNotice] = useState<string | null>(null);

  useEffect(() => {
    setArea(initialArea);
  }, [initialArea]);

  const loadOptimizerData = useCallback(async () => {
    setLoading(true);
    try {
      const [radarRes, doctorRes] = await Promise.all([
        fetchSellerBenchmarkRadar(token, { shop, products, orders, reviews }),
        fetchSellerListingDoctor(token, { shop, products, orders, reviews }),
      ]);
      setRadar(radarRes);
      setDoctorData(doctorRes);
    } finally {
      setLoading(false);
    }
  }, [token, shop, products, orders, reviews]);

  useEffect(() => {
    void loadOptimizerData();
  }, [loadOptimizerData]);

  return (
    <div className="sc-stack-col">
      {/* 3-Area Navigation Header */}
      <div className="sc-optimizer-nav-bar">
        <div className="seller-filter-pills">
          <button
            type="button"
            className={`seller-filter-pill ${area === 'KHU_A' ? 'is-active' : ''}`}
            onClick={() => setArea('KHU_A')}
          >
            <span>So sánh với ngành hàng (Ẩn danh)</span>
          </button>
          <button
            type="button"
            className={`seller-filter-pill ${area === 'KHU_B' ? 'is-active' : ''}`}
            onClick={() => setArea('KHU_B')}
          >
            <span>Kiểm tra bài đăng &amp; Đánh giá gấp</span>
          </button>
          <button
            type="button"
            className={`seller-filter-pill ${area === 'KHU_C' ? 'is-active' : ''}`}
            onClick={() => setArea('KHU_C')}
          >
            <Flame size={15} weight="fill" />
            <span>Kế hoạch chiến dịch &amp; Tự động hóa</span>
          </button>
        </div>

        <button
          type="button"
          className="seller-refresh-btn"
          disabled={loading}
          onClick={() => void loadOptimizerData()}
        >
          <ArrowClockwise size={14} weight="bold" />
          {loading ? 'Đang phân tích...' : 'Đồng bộ lại AI'}
        </button>
      </div>

      {/* KHU A: 17-Aspect Competitive Benchmark Radar (`S5-M3`, `D-050`) */}
      {area === 'KHU_A' && radar && (
        <div className="sc-stack-col">
          {!radar.kAnonymitySatisfied && (
            <div className="sc-k-anon-banner" role="status">
              <LockKey size={20} weight="fill" color="#b45309" />
              <div>
                <strong>
                  Bảo vệ ẩn danh chéo giữa các gian hàng (cần tối thiểu {radar.minRequiredPeers} shop cùng ngành)
                </strong>
                <p>
                  {radar.privacyNotice ||
                    `Hiện mới có ${radar.activePeerShopCount}/${radar.minRequiredPeers} gian hàng đối chuẩn cùng ngành ${radar.category}. Hệ thống tạm ẩn đường Trung bình Ngành để bảo mật thông tin đối thủ.`}
                </p>
              </div>
            </div>
          )}

          <div className="sc-radar-grid">
            <section className="sc-panel">
              <div className="sc-panel-head">
                <div>
                  <h2>So sánh 17 Tiêu chí: Shop Bạn vs Trung bình Ngành ({radar.category})</h2>
                  <p>
                    Đối chiếu trực tiếp từ đánh giá khách hàng xác thực · Số shop cùng ngành:{' '}
                    <strong>{radar.activePeerShopCount}</strong>
                  </p>
                </div>
              </div>

              <DualLayer17AspectRadar
                axes={radar.axes}
                showIndustryLayer={radar.kAnonymitySatisfied}
              />

              <div className="sc-radar-price-row">
                <div>
                  <span>Giá trung vị Shop bạn:</span>
                  <strong>{formatVnd(radar.shopMedianPriceVnd)}</strong>
                </div>
                <div>
                  <span>Giá trung vị Ngành:</span>
                  <strong>
                    {radar.kAnonymitySatisfied && radar.categoryMedianPriceVnd !== null
                      ? formatVnd(radar.categoryMedianPriceVnd)
                      : 'Ẩn (Chưa đủ k >= 3)'}
                  </strong>
                </div>
              </div>
            </section>

            <section className="sc-panel">
              <div className="sc-panel-head">
                <div>
                  <h3>Bảng Chênh lệch Từng Khía cạnh (+/-%)</h3>
                  <p>Ưu tiên xử lý các trục âm sâu ở Khu B Bác sĩ Listing</p>
                </div>
              </div>

              <div className="sc-table-scroll">
                <table className="sc-table">
                  <thead>
                    <tr>
                      <th>Khía cạnh</th>
                      <th>Shop mình</th>
                      <th>Ngành</th>
                      <th>Chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {radar.axes.map((ax) => (
                      <tr key={ax.aspect}>
                        <td>
                          <strong>{ax.labelVi}</strong>
                        </td>
                        <td>{ax.shopScorePercent}%</td>
                        <td>
                          {radar.kAnonymitySatisfied && ax.categoryAvgPercent !== null
                            ? `${ax.categoryAvgPercent}%`
                            : '—'}
                        </td>
                        <td>
                          {radar.kAnonymitySatisfied && ax.deltaPercent !== null ? (
                            <span
                              className={
                                ax.deltaPercent >= 0 ? 'sc-text-ok' : 'sc-text-danger'
                              }
                            >
                              {ax.deltaPercent >= 0
                                ? `+${ax.deltaPercent}%`
                                : `${ax.deltaPercent}%`}
                            </span>
                          ) : (
                            <span className="sc-muted-text">Ẩn k&lt;3</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* KHU B: Multimodal Listing Doctor + Smart Bundles + Priority Reviews §4.3 */}
      {area === 'KHU_B' && doctorData && (
        <div className="sc-stack-col">
          {docNotice && (
            <div className="sc-alert is-ok" role="status">
              <CheckCircle size={17} weight="fill" />
              <span>{docNotice}</span>
            </div>
          )}

          {/* Product Multimodal Diagnoses */}
          <section className="sc-panel">
            <div className="sc-panel-head">
              <div>
                <h2>
                  <Sparkle size={18} weight="fill" color="#2563eb" /> Kiểm tra Hình ảnh &amp; Nội
                  dung Sản phẩm
                </h2>
                <p>
                  Đối chiếu ảnh sản phẩm và mô tả với phản hồi thực tế của người mua để tăng tỷ lệ
                  chốt đơn
                </p>
              </div>
            </div>

            <div className="sc-stack-col">
              {doctorData.diagnoses.map((doc) => {
                const isApproved = Boolean(approvedDocIds[doc.productId]);
                const needSpecCheck = doc.touchesHardSpecs;
                const specChecked = Boolean(confirmedSpecs[doc.productId]);

                return (
                  <article key={doc.productId} className="sc-doc-card">
                    <div className="sc-doc-card-head">
                      <div className="sc-inv-prod-cell">
                        {doc.imageUrl ? (
                          <img src={doc.imageUrl} alt="" />
                        ) : (
                          <span className="sc-prod-thumb-ph">
                            <Package size={16} />
                          </span>
                        )}
                        <div>
                          <strong>{doc.productName}</strong>
                          <span>
                            Biến thể ảnh hưởng:{' '}
                            <code>{doc.affectedVariants.join(', ') || 'Chung'}</code>
                          </span>
                        </div>
                      </div>

                      <div className="sc-doc-score-box">
                        <span
                          className={`seller-badge ${
                            doc.skuShieldStatus === 'WARNING'
                              ? 'seller-badge-warning'
                              : 'seller-badge-success'
                          }`}
                        >
                          {doc.skuShieldStatus === 'WARNING' ? (
                            <ShieldWarning size={13} weight="fill" />
                          ) : (
                            <ShieldCheck size={13} weight="fill" />
                          )}
                          Khiên {doc.skuShieldStatus}
                        </span>

                        <div className="sc-health-score-bar">
                          <small>
                            Listing Health: <b>{doc.healthScoreBefore}</b> →{' '}
                            <b className="sc-text-ok">{doc.healthScoreAfter}/100</b>
                          </small>
                          <div className="sc-health-bar">
                            <span style={{ width: `${doc.healthScoreAfter}%` }} />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Visual Audit & Root Causes */}
                    <div className="sc-doc-audit-grid">
                      <div className="sc-doc-box">
                        <strong>
                          <Eye size={14} weight="bold" /> Kết quả Khám Ảnh (Visual Audit)
                        </strong>
                        <p>
                          Số ảnh: <b>{doc.visualAudit.imageCount}</b> · Tỷ lệ chủ thể:{' '}
                          <b>{doc.visualAudit.subjectCoveragePercent}%</b>
                          {doc.visualAudit.hasVisualReviewMismatch && (
                            <span className="sc-text-danger"> · Có độ lệch ảnh vs review</span>
                          )}
                        </p>
                        <ul>
                          {doc.visualAudit.notes.map((n, idx) => (
                            <li key={idx}>{n}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="sc-doc-box">
                        <strong>
                          <WarningCircle size={14} weight="fill" color="#f59e0b" /> Nguyên nhân
                          gốc từ bình luận thật
                        </strong>
                        {doc.rootCauses.length === 0 ? (
                          <p className="sc-muted-text">
                            Chưa phát hiện khía cạnh bị chê nổi bật — chỉ đề xuất làm giàu ảnh &amp;
                            hướng dẫn chọn phân loại.
                          </p>
                        ) : (
                          <ul>
                            {doc.rootCauses.map((rc, i) => (
                              <li key={i}>
                                <b>{rc.aspect}</b> ({rc.negativeCount} lượt chê): “
                                {rc.sampleQuotes[0]}”
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Before <-> After Diff */}
                    <div className="sc-doc-diff-grid">
                      <div className="sc-diff-col is-before">
                        <span>MÔ TẢ HIỆN TẠI (TRƯỚC)</span>
                        <p>{doc.currentDescription}</p>
                      </div>
                      <div className="sc-diff-col is-after">
                        <span>BẢN VÁ ĐỀ XUẤT (SAU)</span>
                        <p>{doc.proposedDescription}</p>
                        <div className="sc-guide-pill">
                          <strong>Hướng dẫn chọn Size / Loại da cho Buyer AI:</strong>{' '}
                          {doc.proposedCareOrSizeGuide}
                        </div>
                      </div>
                    </div>

                    {/* Hard Spec Red Warning Box (`D-051`) */}
                    {needSpecCheck && (
                      <div className="sc-hard-spec-redbox">
                        <div className="sc-hard-spec-head">
                          <ShieldWarning size={17} weight="fill" />
                          <strong>
                            LƯU Ý QUAN TRỌNG · Nội dung có liên quan thông số kỹ thuật sản phẩm
                          </strong>
                        </div>
                        <p>
                          {doc.hardSpecWarning ||
                            'AI bị cấm tự thay đổi/bịa định lượng kỹ thuật. Hãy kiểm tra khớp nhãn gốc và tick xác nhận bên dưới để mở khóa nút Duyệt.'}
                        </p>
                        <label className="sc-hard-spec-check">
                          <input
                            type="checkbox"
                            checked={specChecked}
                            onChange={(e) =>
                              setConfirmedSpecs((prev) => ({
                                ...prev,
                                [doc.productId]: e.target.checked,
                              }))
                            }
                          />
                          <span>
                            Tôi đã đối chiếu thông số kỹ thuật thật và chịu trách nhiệm duyệt bản
                            vá này
                          </span>
                        </label>
                      </div>
                    )}

                    <div className="sc-doc-actions">
                      <button
                        type="button"
                        disabled={isApproved || (needSpecCheck && !specChecked)}
                        className="seller-btn-primary"
                        onClick={() => {
                          setApprovedDocIds((prev) => ({ ...prev, [doc.productId]: true }));
                          setDocNotice(
                            `Đã duyệt bản vá cho "${doc.productName}" (Health Score dự kiến ${doc.healthScoreBefore} -> ${doc.healthScoreAfter}/100). Bạn có thể xuất bản đồng bộ trong Khu C.`,
                          );
                        }}
                      >
                        <CheckCircle size={15} weight="bold" />
                        {isApproved
                          ? 'Đã duyệt bản vá'
                          : 'Duyệt bản vá Listing & Hướng dẫn Size/Da'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Smart Bundles */}
          <section className="sc-panel">
            <div className="sc-panel-head">
              <div>
                <h3>Gợi ý Ghép Combo Sản phẩm Đẩy Hàng Tồn</h3>
                <p>Ghép sản phẩm bán chạy với sản phẩm tồn kho chất lượng cao</p>
              </div>
            </div>

            {doctorData.smartBundles.length === 0 ? (
              <p className="sc-muted-text">Chưa đủ 2 sản phẩm để gợi ý ghép combo.</p>
            ) : (
              <div className="sc-bundles-grid">
                {doctorData.smartBundles.map((b, i) => (
                  <article key={i} className="sc-bundle-card">
                    <div className="sc-bundle-pair">
                      <div>
                        <small>Hero hút khách</small>
                        <strong>{b.heroProductName}</strong>
                      </div>
                      <span className="sc-bundle-plus">+</span>
                      <div>
                        <small>
                          Xả tồn ({b.overstockQty} sp · Tin cậy {b.overstockTrustPercent}%)
                        </small>
                        <strong>{b.overstockProductName}</strong>
                      </div>
                    </div>
                    <p>{b.rationale}</p>
                    <div className="sc-bundle-foot">
                      <span className="sc-soft-badge">
                        Độ phù hợp: {Math.round(b.similarityScore * 100)}%
                      </span>
                      <strong className="is-rose">
                        Giảm combo đề xuất: -{formatVnd(b.suggestedBundleDiscountVnd)}
                      </strong>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Priority Review Queue */}
          <section className="sc-panel">
            <div className="sc-panel-head">
              <div>
                <h3>Bảng Xếp hạng Đánh giá Cần Ưu tiên Trả lời</h3>
                <p>
                  Tính từ mức độ hài lòng, chủ đề quan trọng, độ tin cậy và thời gian đánh giá
                </p>
              </div>
              <span className="sc-inv-pill is-amber">
                Đã cách ly {doctorData.spamQuarantineCount} review nghi spam
              </span>
            </div>

            {doctorData.prioritizedReviews.length === 0 ? (
              <p className="sc-muted-text">Chưa có review xác thực cần ưu tiên phản hồi.</p>
            ) : (
              <div className="sc-table-scroll">
                <table className="sc-table">
                  <thead>
                    <tr>
                      <th>Điểm khẩn cấp</th>
                      <th>Sản phẩm / Khách</th>
                      <th>Nội dung đánh giá</th>
                      <th>Nháp gợi ý</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doctorData.prioritizedReviews.slice(0, 10).map((pr) => (
                      <tr key={pr.reviewId}>
                        <td>
                          <strong
                            className={
                              pr.priorityScore >= 70 ? 'sc-text-danger' : 'is-rose'
                            }
                          >
                            {pr.priorityScore}/100
                          </strong>
                          <br />
                          <small className="sc-muted-text">
                            Sao:{pr.priorityBreakdown.starSeverity} · Trục:
                            {pr.priorityBreakdown.aspectCriticality} · c_i:
                            {pr.credibilityWeight.toFixed(2)}
                          </small>
                        </td>
                        <td>
                          <strong>{pr.productName}</strong>
                          <br />
                          <span>
                            {pr.buyerDisplayName} · {pr.rating}
                            <Star size={11} weight="fill" color="#f59e0b" />
                          </span>
                        </td>
                        <td>“{pr.content}”</td>
                        <td>
                          <small>{pr.suggestedDraftReply}</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* KHU C: Autonomous Action Center (`DAC-51`) */}
      {area === 'KHU_C' && (
        <SellerActionCenter
          token={token}
          shop={shop}
          products={products}
          orders={orders}
          reviews={reviews}
          initialProposalsData={initialProposalsData}
          onProposalsUpdated={onProposalsUpdated}
          onJumpReviews={onJumpReviews}
        />
      )}
    </div>
  );
}
