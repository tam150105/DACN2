import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChartBar,
  Crown,
  FlagBanner,
  Money,
  Package,
  ShieldWarning,
  Star,
  Storefront,
  Users,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd, ProductCategory } from '../../services/catalogApi';
import {
  ACTION_LABELS_VI,
  ADMIN_CATEGORY_LABELS_VI,
  AdminCaseDto,
  AdminEnrichedCaseDto,
  AdminEnrichedPulseWarningDto,
  AdminOverviewDto,
  AdminPulseBucketDto,
  AdminPulseDto,
  REASON_CODE_LABELS_VI,
  TARGET_TYPE_LABELS_VI,
  TargetType,
} from '../../services/adminApi';

interface AdminPulseTabProps {
  overview: AdminOverviewDto | null;
  pulse: AdminPulseDto | null;
  cases: AdminCaseDto[] | null;
  loading: boolean;
  pulseError: string | null;
  onOpenCaseDetail: (caseId: string) => void;
  onOpenQuickCase: (targetType: TargetType, targetId: string) => void;
  onOpenReviewQueue: () => void;
  onRefresh: () => void;
}

type CategoryFilter = 'ALL' | ProductCategory;

function formatDateRange(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function summarizeCategories(
  pulse: AdminPulseDto,
  categoryFilter: CategoryFilter,
): AdminPulseBucketDto & { daily: AdminPulseDto['byCategory'][number]['daily'] } {
  if (categoryFilter !== 'ALL') {
    const found = pulse.byCategory.find((c) => c.category === categoryFilter);
    if (found) {
      return {
        sampleCount: found.sampleCount,
        insufficientData: found.insufficientData,
        aiFlaggedCount: found.aiFlaggedCount,
        reviewedCount: found.reviewedCount,
        unresolvedFlagCount: found.unresolvedFlagCount,
        daily: found.daily,
      };
    }
    return {
      sampleCount: 0,
      insufficientData: true,
      aiFlaggedCount: 0,
      reviewedCount: 0,
      unresolvedFlagCount: 0,
      daily: [],
    };
  }

  const dailyCount = pulse.byCategory[0]?.daily?.length ?? 14;
  const mergedDaily = Array.from({ length: dailyCount }, (_, idx) => {
    let sampleCount = 0;
    let aiFlaggedCount = 0;
    let reviewedCount = 0;
    let unresolvedFlagCount = 0;
    let from = '';
    let to = '';

    for (const cat of pulse.byCategory) {
      const day = cat.daily[idx];
      if (!day) continue;
      if (!from) from = day.from;
      if (!to) to = day.to;
      sampleCount += day.sampleCount;
      aiFlaggedCount += day.aiFlaggedCount;
      reviewedCount += day.reviewedCount;
      unresolvedFlagCount += day.unresolvedFlagCount;
    }

    return {
      from,
      to,
      sampleCount,
      insufficientData: sampleCount < 5,
      aiFlaggedCount,
      reviewedCount,
      unresolvedFlagCount,
    };
  });

  const sampleCount = pulse.byCategory.reduce((s, c) => s + c.sampleCount, 0);
  const aiFlaggedCount = pulse.byCategory.reduce(
    (s, c) => s + c.aiFlaggedCount,
    0,
  );
  const reviewedCount = pulse.byCategory.reduce(
    (s, c) => s + c.reviewedCount,
    0,
  );
  const unresolvedFlagCount = pulse.byCategory.reduce(
    (s, c) => s + c.unresolvedFlagCount,
    0,
  );

  return {
    sampleCount,
    insufficientData: sampleCount < 5,
    aiFlaggedCount,
    reviewedCount,
    unresolvedFlagCount,
    daily: mergedDaily,
  };
}

export function AdminPulseTab({
  overview,
  pulse,
  cases,
  loading,
  pulseError,
  onOpenCaseDetail,
  onOpenQuickCase,
  onOpenReviewQueue,
  onRefresh,
}: AdminPulseTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');

  const activeBucket = useMemo(() => {
    if (!pulse) return null;
    return summarizeCategories(pulse, categoryFilter);
  }, [pulse, categoryFilter]);

  const caseStats = useMemo(() => {
    if (!cases) return null;
    const openCases = cases.filter((c) => c.status === 'OPEN').length;
    const restrictedShops = new Set(
      cases
        .filter((c) => c.targetType === 'SHOP' && c.action === 'RESTRICT')
        .map((c) => c.targetId),
    ).size;
    const restrictedProducts = new Set(
      cases
        .filter((c) => c.targetType === 'PRODUCT' && c.action === 'RESTRICT')
        .map((c) => c.targetId),
    ).size;
    return { openCases, restrictedShops, restrictedProducts };
  }, [cases]);

  if (pulseError && !pulse) {
    return (
      <div className="adm-card">
        <div className="adm-alert is-warn" role="alert">
          <div>
            <strong>Dữ liệu tổng hợp toàn sàn đang được cập nhật</strong>
            <p style={{ margin: '4px 0 0' }}>{pulseError}</p>
            <small>
              Hệ thống chỉ hiển thị số liệu thực tế từ cơ sở dữ liệu khi dịch vụ sẵn sàng.
            </small>
          </div>
          <button type="button" className="adm-btn adm-btn-sm" onClick={onRefresh}>
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  if (loading && !pulse) {
    return (
      <div className="adm-card">
        <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
          Đang tải tổng hợp Platform Pulse 14 ngày...
        </p>
      </div>
    );
  }

  if (!pulse || !activeBucket) {
    return (
      <div className="adm-card">
        <div className="adm-empty-state">
          <ChartBar size={28} weight="duotone" />
          <strong>Chưa có dữ liệu tổng hợp Platform Pulse</strong>
          <p>
            Tổng hợp sẽ hiển thị khi có dữ liệu đánh giá 14 ngày gần nhất và hồ sơ
            kiểm duyệt từ máy chủ.
          </p>
        </div>
      </div>
    );
  }

  const dailyRows = activeBucket.daily;
  const maxDailyY = Math.max(
    4,
    ...dailyRows.map((d) => Math.max(d.sampleCount, d.aiFlaggedCount, d.reviewedCount)),
  );
  const svgW = 700;
  const svgH = 220;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const groupW = dailyRows.length > 0 ? plotW / dailyRows.length : plotW;
  const barW = Math.max(8, Math.min(18, groupW * 0.45));

  const enrichedWarnings: AdminEnrichedPulseWarningDto[] =
    overview?.pulse?.warnings ?? pulse.warnings;
  const enrichedTopCases: AdminEnrichedCaseDto[] =
    overview?.pulse?.topCases ?? pulse.topCases;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Executive Marketplace KPI Strip (Real MongoDB GMV / Orders / Shops / Users) */}
      {overview && (
        <div className="adm-kpi-grid">
          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Money size={15} weight="duotone" color="var(--adm-plum)" />
              <span>Tổng GMV toàn sàn</span>
            </span>
            <strong className="adm-kpi-value" style={{ fontSize: 21, color: 'var(--adm-plum)' }}>
              {formatVnd(overview.kpis.totalGmvVnd)}
            </strong>
            <span className="adm-kpi-meta">
              Hoa hồng sàn ước tính: {formatVnd(overview.kpis.estimatedPlatformFeeVnd)}
            </span>
          </div>

          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Package size={15} weight="duotone" color="#2563eb" />
              <span>Tổng đơn hàng</span>
            </span>
            <strong className="adm-kpi-value">{overview.kpis.totalOrders}</strong>
            <span className="adm-kpi-meta">
              Hoàn tất: {overview.kpis.completedOrders} · Tỷ lệ hủy: {overview.kpis.cancelRatePct}%
            </span>
          </div>

          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Storefront size={15} weight="duotone" color="#059669" />
              <span>Gian hàng &amp; Sản phẩm</span>
            </span>
            <strong className="adm-kpi-value">
              {overview.kpis.activeShops} / {overview.kpis.activeProducts}
            </strong>
            <span className="adm-kpi-meta">
              Đang khóa: {overview.kpis.restrictedShops} shop · {overview.kpis.restrictedProducts} SP
            </span>
          </div>

          <div className="adm-kpi-card">
            <span className="adm-kpi-label">
              <Users size={15} weight="duotone" color="#7c3aed" />
              <span>Người dùng trên sàn</span>
            </span>
            <strong className="adm-kpi-value">
              {overview.kpis.totalBuyers + overview.kpis.totalSellers}
            </strong>
            <span className="adm-kpi-meta">
              {overview.kpis.totalBuyers} người mua · {overview.kpis.totalSellers} chủ shop
              {overview.kpis.bannedUsers > 0 ? ` · ${overview.kpis.bannedUsers} bị khóa` : ''}
            </span>
          </div>
        </div>
      )}

      {/* Top Shops GMV Leaderboard */}
      {overview && overview.topShops.length > 0 && (
        <section className="adm-card" style={{ gap: 10 }}>
          <div className="adm-card-head">
            <h3 style={{ margin: 0, fontSize: 15 }}>Top Gian hàng theo Doanh thu (GMV)</h3>
            <button type="button" className="adm-btn adm-btn-sm adm-btn-plum" onClick={onOpenReviewQueue}>
              <FlagBanner size={14} weight="bold" />
              <span>Duyệt ngay {overview.kpis.pendingFlaggedReviews} review bị gắn cờ</span>
            </button>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-data-table">
              <thead>
                <tr>
                  <th>Gian hàng</th>
                  <th>Doanh thu GMV</th>
                  <th>Tổng đơn</th>
                  <th>Hoàn tất</th>
                  <th>Đã hủy</th>
                </tr>
              </thead>
              <tbody>
                {overview.topShops.map((s) => (
                  <tr key={s.shopId}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong>{s.shopName}</strong>
                        {s.badge === 'MALL' && (
                          <span className="adm-badge-mall">
                            <Crown size={10} weight="fill" /> Mall
                          </span>
                        )}
                        {s.badge === 'PREFERRED' && (
                          <span className="adm-badge-pref">
                            <Star size={10} weight="fill" /> Yêu thích
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <strong style={{ color: 'var(--adm-plum)' }}>{formatVnd(s.gmvVnd)}</strong>
                    </td>
                    <td>{s.orderCount}</td>
                    <td>{s.completedCount}</td>
                    <td>{s.cancelledCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Top KPI Strip (Only API-derived metrics; never fabricated) */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card">
          <span className="adm-kpi-label">
            <FlagBanner size={15} weight="duotone" color="var(--brand-rose)" />
            <span>Review nghi vấn chờ duyệt</span>
          </span>
          <strong className="adm-kpi-value">
            {activeBucket.unresolvedFlagCount}
          </strong>
          <span className="adm-kpi-meta">
            Đã duyệt: {activeBucket.reviewedCount} / Tổng gắn cờ:{' '}
            {activeBucket.aiFlaggedCount} (n={activeBucket.sampleCount})
          </span>
        </div>

        <div className="adm-kpi-card">
          <span className="adm-kpi-label">
            <Storefront size={15} weight="duotone" color="var(--warning)" />
            <span>Shop / SP đang hạn chế</span>
          </span>
          {caseStats ? (
            <>
              <strong className="adm-kpi-value">
                {caseStats.restrictedShops} / {caseStats.restrictedProducts}
              </strong>
              <span className="adm-kpi-meta">
                {caseStats.restrictedShops} shop · {caseStats.restrictedProducts}{' '}
                sản phẩm đang áp lệnh RESTRICT
              </span>
            </>
          ) : (
            <>
              <strong className="adm-kpi-value is-muted">
                Dữ liệu đang thiếu
              </strong>
              <span className="adm-kpi-meta">
                Không tải được danh sách hồ sơ để đếm lệnh hạn chế.
              </span>
            </>
          )}
        </div>

        <div className="adm-kpi-card">
          <span className="adm-kpi-label">
            <ShieldWarning size={15} weight="duotone" color="var(--danger)" />
            <span>Hồ sơ chờ xử lý (OPEN)</span>
          </span>
          {caseStats ? (
            <>
              <strong className="adm-kpi-value">{caseStats.openCases}</strong>
              <span className="adm-kpi-meta">
                Ưu tiên Top {pulse.topCases.length} ca nổi bật bên dưới
              </span>
            </>
          ) : (
            <>
              <strong className="adm-kpi-value is-muted">
                Dữ liệu đang thiếu
              </strong>
              <span className="adm-kpi-meta">Chưa có danh sách hồ sơ.</span>
            </>
          )}
        </div>

        <div className="adm-kpi-card">
          <span className="adm-kpi-label">
            <WarningCircle size={15} weight="duotone" color="var(--warning)" />
            <span>Cảnh báo lặp cờ AI (&ge;3 mẫu)</span>
          </span>
          <strong className="adm-kpi-value">{pulse.warnings.length}</strong>
          <span className="adm-kpi-meta">
            Tổng mẫu 14 ngày toàn sàn: {pulse.sampleCount}
          </span>
        </div>
      </div>

      {/* Category Filter + 14-day Trend + Top-3 Cases */}
      <div className="adm-pulse-grid">
        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h2>Xu hướng Kiểm duyệt {pulse.days} ngày gần nhất</h2>
              <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--ink-muted)' }}>
                Từ {formatDateRange(pulse.from)} đến {formatDateRange(pulse.to)} · Tách
                biệt review bị gắn cờ AI với quyết định đã duyệt của Admin
              </p>
            </div>
            <span className="adm-pill">
              Số mẫu (n): {activeBucket.sampleCount}
            </span>
          </div>

          <div className="adm-cat-chips" role="group" aria-label="Lọc theo 3 ngành hàng">
            <button
              type="button"
              className={`adm-cat-chip ${categoryFilter === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setCategoryFilter('ALL')}
            >
              <span>Tất cả ngành</span>
              <span>({pulse.sampleCount})</span>
            </button>
            {pulse.byCategory.map((cat) => (
              <button
                key={cat.category}
                type="button"
                className={`adm-cat-chip ${categoryFilter === cat.category ? 'is-active' : ''}`}
                onClick={() => setCategoryFilter(cat.category)}
              >
                <span>{ADMIN_CATEGORY_LABELS_VI[cat.category] ?? cat.category}</span>
                <span>({cat.sampleCount})</span>
              </button>
            ))}
          </div>

          {activeBucket.insufficientData && (
            <div className="adm-alert is-warn" role="status">
              <div>
                <strong>
                  Chưa đủ mẫu thống kê ({activeBucket.sampleCount} &lt; 5 mẫu trong{' '}
                  {pulse.days} ngày)
                </strong>
                <p style={{ margin: '2px 0 0' }}>
                  UI giữ nguyên số liệu thật từ máy chủ, không tự nội suy hoặc sinh
                  thêm chỉ số còn thiếu.
                </p>
              </div>
            </div>
          )}

          {activeBucket.sampleCount === 0 ? (
            <div className="adm-empty-state">
              <ChartBar size={24} weight="duotone" />
              <strong>Chưa có review xác thực nào trong khung 14 ngày cho bộ lọc này</strong>
              <p>
                Số mẫu bằng 0. Chuyển ngành hàng khác hoặc đợi phát sinh đánh giá mới.
              </p>
            </div>
          ) : (
            <>
              <div className="adm-chart-wrap">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="adm-chart-svg"
                  role="img"
                  aria-label="Biểu đồ 14 ngày Platform Pulse"
                >
                  {[0, 0.5, 1].map((ratio) => {
                    const y = padT + plotH * (1 - ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="#e4e4e7"
                          strokeWidth={1}
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          fontSize="10"
                          textAnchor="end"
                          fill="#71717a"
                        >
                          {Math.round(maxDailyY * ratio)}
                        </text>
                      </g>
                    );
                  })}

                  {dailyRows.map((d, idx) => {
                    const cx = padL + idx * groupW + groupW / 2;
                    const sampleH = (d.sampleCount / maxDailyY) * plotH;
                    const flaggedH = (d.aiFlaggedCount / maxDailyY) * plotH;
                    const reviewedH = (d.reviewedCount / maxDailyY) * plotH;
                    const showLabel =
                      idx === 0 || idx === dailyRows.length - 1 || idx % 3 === 0;
                    return (
                      <g key={d.from || idx}>
                        <rect
                          x={cx - barW * 0.9}
                          y={padT + plotH - sampleH}
                          width={barW * 0.58}
                          height={Math.max(0, sampleH)}
                          rx={2}
                          fill="#94a3b8"
                        />
                        <rect
                          x={cx - barW * 0.28}
                          y={padT + plotH - flaggedH}
                          width={barW * 0.58}
                          height={Math.max(0, flaggedH)}
                          rx={2}
                          fill="#2563eb"
                        />
                        <rect
                          x={cx + barW * 0.34}
                          y={padT + plotH - reviewedH}
                          width={barW * 0.58}
                          height={Math.max(0, reviewedH)}
                          rx={2}
                          fill="#047857"
                        />
                        {showLabel && (
                          <text
                            x={cx}
                            y={svgH - 8}
                            fontSize="9.5"
                            textAnchor="middle"
                            fill="#71717a"
                          >
                            {d.from ? formatDateRange(d.from) : `N-${14 - idx}`}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="adm-chart-legend">
                <span>
                  <i className="adm-legend-dot" style={{ background: '#94a3b8' }} />
                  Số mẫu đánh giá thật
                </span>
                <span>
                  <i className="adm-legend-dot" style={{ background: '#2563eb' }} />
                  AI gắn cờ nghi vấn
                </span>
                <span>
                  <i className="adm-legend-dot" style={{ background: '#047857' }} />
                  Admin đã duyệt quyết định
                </span>
              </div>
            </>
          )}

          {/* Category breakdown table */}
          <div className="adm-daily-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Ngành hàng</th>
                  <th>Số mẫu</th>
                  <th>AI gắn cờ</th>
                  <th>Đã duyệt</th>
                  <th>Chờ duyệt</th>
                  <th>Trạng thái mẫu</th>
                </tr>
              </thead>
              <tbody>
                {pulse.byCategory.map((cat) => (
                  <tr key={cat.category}>
                    <td>
                      <strong>{ADMIN_CATEGORY_LABELS_VI[cat.category]}</strong>
                    </td>
                    <td>{cat.sampleCount}</td>
                    <td>{cat.aiFlaggedCount}</td>
                    <td>{cat.reviewedCount}</td>
                    <td>
                      <strong
                        style={{
                          color:
                            cat.unresolvedFlagCount > 0
                              ? 'var(--brand-rose)'
                              : 'var(--ink)',
                        }}
                      >
                        {cat.unresolvedFlagCount}
                      </strong>
                    </td>
                    <td>
                      {cat.insufficientData ? (
                        <span className="adm-pill is-warn">Thiếu mẫu (n &lt; 5)</span>
                      ) : (
                        <span className="adm-pill is-ok">Đủ mẫu</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right column: Top-3 Priority Cases + Repeat Warnings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="adm-card">
            <div className="adm-card-head">
              <h3>Top 3 Hồ Sơ Cần Xử Lý Ngay</h3>
              <span className="adm-pill is-danger">
                {pulse.topCases.length} hồ sơ
              </span>
            </div>

            {pulse.topCases.length === 0 ? (
              <div className="adm-empty-state">
                <strong>Không có hồ sơ đang mở nào trong Top 3</strong>
                <p>
                  Hàng đợi ưu tiên hiện trống. Khi phát sinh hồ sơ vi phạm hoặc
                  review nghi vấn mới sẽ hiện tại đây.
                </p>
              </div>
            ) : (
              <div className="adm-top3-list">
                {enrichedTopCases.map((c, idx) => (
                  <div key={c.id} className="adm-top3-item">
                    <div className="adm-top3-top">
                      <span className="adm-pill is-indigo">
                        #{idx + 1} · {TARGET_TYPE_LABELS_VI[c.targetType]}
                      </span>
                      <span className="adm-pill is-warn">
                        {c.source === 'AI' ? 'Nguồn: AI' : 'Nguồn: Admin'}
                      </span>
                    </div>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>
                        {c.targetName || REASON_CODE_LABELS_VI[c.reasonCode] || c.reasonCode}
                      </strong>
                      <div style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
                        {REASON_CODE_LABELS_VI[c.reasonCode] ?? c.reasonCode}
                        {c.shopName && c.targetType !== 'SHOP' ? ` · ${c.shopName}` : ''}
                        {c.action && ` · ${ACTION_LABELS_VI[c.action]}`}
                      </div>
                    </div>
                    <div>
                      <button
                        type="button"
                        className="adm-btn adm-btn-dark adm-btn-sm"
                        onClick={() => onOpenCaseDetail(c.id)}
                      >
                        <span>Mở hồ sơ xử lý</span>
                        <ArrowRight size={14} weight="bold" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="adm-card">
            <div className="adm-card-head">
              <h3>Cảnh báo lặp cờ AI (&ge; 3 mẫu)</h3>
              <span className="adm-pill">{enrichedWarnings.length}</span>
            </div>
            {enrichedWarnings.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)' }}>
                Chưa phát hiện gian hàng hoặc sản phẩm nào có từ 3 mẫu gắn cờ chưa
                duyệt trở lên trong 14 ngày.
              </p>
            ) : (
              <div className="adm-warning-list">
                {enrichedWarnings.map((w) => (
                  <div key={`${w.targetType}:${w.targetId}`} className="adm-warning-row">
                    <div>
                      <strong>
                        {TARGET_TYPE_LABELS_VI[w.targetType]} · {w.targetName || w.targetId}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {w.shopName && w.targetType === 'PRODUCT' ? `${w.shopName} · ` : ''}
                        {w.flaggedSampleCount} mẫu nghi vấn chưa duyệt
                      </div>
                    </div>
                    <button
                      type="button"
                      className="adm-btn adm-btn-sm"
                      onClick={() => onOpenQuickCase(w.targetType, w.targetId)}
                    >
                      Tạo / mở hồ sơ
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
