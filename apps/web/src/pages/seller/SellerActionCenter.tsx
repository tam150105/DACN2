import { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  CheckCircle,
  ClockCounterClockwise,
  Eye,
  Flame,
  Globe,
  Info,
  Lightning,
  LockKey,
  Package,
  Robot,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  Ticket,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  ActionProposalDto,
  ActionProposalsListResponseDto,
  approveSellerActionProposal,
  AutopilotConfigDto,
  ConfidenceLevel,
  fetchSellerActionProposals,
  generateSellerPlaybook,
  rollbackSellerActionProposal,
  SeasonKey,
  SellerProductDto,
  SellerReviewItemDto,
  SellerShopDto,
  StopLossRuleDto,
  updateSellerAutopilotConfig,
} from '../../services/sellerApi';
import { SellerOrderDto } from '../../services/sellerOrderApi';

interface SellerActionCenterProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  orders: SellerOrderDto[];
  reviews: SellerReviewItemDto[];
  initialProposalsData?: ActionProposalsListResponseDto | null;
  onProposalsUpdated?: (data: ActionProposalsListResponseDto) => void;
  onJumpReviews?: () => void;
}

const SEASON_CHIPS: Array<{ key: SeasonKey; icon: string; label: string }> = [
  { key: 'NOEL', icon: '🎄', label: 'Noel' },
  { key: 'HALLOWEEN', icon: '🎃', label: 'Halloween' },
  { key: 'SUMMER', icon: '☀️', label: 'Mùa Hè' },
  { key: 'TET', icon: '🧧', label: 'Tết' },
  { key: 'BLACK_FRIDAY', icon: '🖤', label: 'Black Friday' },
  { key: 'CUSTOM', icon: '✍️', label: 'Tự nhập chủ đề' },
];

const CONFIDENCE_TEXT: Record<ConfidenceLevel, string> = {
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};

const DEFAULT_STOP_LOSS: StopLossRuleDto = {
  minRemainingStockThreshold: 8,
  maxTotalDiscountBudgetVnd: 2000000,
  currentDiscountSpentVnd: 0,
  autoFreezeOnQualitySpike: true,
};

export function SellerActionCenter({
  token,
  shop,
  products,
  orders,
  reviews,
  initialProposalsData = null,
  onProposalsUpdated,
  onJumpReviews,
}: SellerActionCenterProps) {
  const [subTab, setSubTab] = useState<'queue' | 'autopilot' | 'history'>('queue');
  const [proposals, setProposals] = useState<ActionProposalDto[]>(
    initialProposalsData?.proposals ?? [],
  );
  const [autopilot, setAutopilot] = useState<AutopilotConfigDto>(
    initialProposalsData?.autopilotConfig ?? {
      tier1AutoThankFiveStar: false,
      tier2StagingEnabled: true,
      maxAutoRepliesPerHour: 10,
      autoFreezePromoOnQualitySpike: true,
      recentAuditLogs: [],
    },
  );
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Dynamic Seasonal Playbook Generator state
  const [seasonKey, setSeasonKey] = useState<SeasonKey>('NOEL');
  const [customSeasonLabel, setCustomSeasonLabel] = useState('');
  const [enableWebSearch, setEnableWebSearch] = useState(true);
  const [generating, setGenerating] = useState(false);

  // Per-proposal live tuning state
  const [optionChoice, setOptionChoice] = useState<
    Record<string, 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY'>
  >({});
  const [selectedProdIds, setSelectedProdIds] = useState<Record<string, string[]>>({});
  const [enabledSteps, setEnabledSteps] = useState<Record<string, string[]>>({});
  const [seoTabIndex, setSeoTabIndex] = useState<Record<string, number>>({});
  const [discountOverrides, setDiscountOverrides] = useState<Record<string, number>>({});
  const [minOrderOverrides, setMinOrderOverrides] = useState<Record<string, number>>({});
  const [reorderOverrides, setReorderOverrides] = useState<Record<string, number>>({});
  const [pausedVouchers, setPausedVouchers] = useState<Record<string, string[]>>({});
  const [stopLossByProp, setStopLossByProp] = useState<Record<string, StopLossRuleDto>>({});
  const [specConfirmedByProp, setSpecConfirmedByProp] = useState<Record<string, boolean>>({});

  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingAutopilot, setSavingAutopilot] = useState(false);
  const [xrayTarget, setXrayTarget] = useState<ActionProposalDto | null>(null);

  useEffect(() => {
    if (initialProposalsData && proposals.length === 0) {
      setProposals(initialProposalsData.proposals);
      setAutopilot(initialProposalsData.autopilotConfig);
    }
  }, [initialProposalsData, proposals.length]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchSellerActionProposals(token, 'ALL', { shop, products, orders, reviews })
      .then((res) => {
        if (cancelled) return;
        setProposals(res.proposals);
        setAutopilot(res.autopilotConfig);
        onProposalsUpdated?.(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, shop?.id, products.length, orders.length]);

  const activeShopVouchers = useMemo(
    () => (shop?.vouchers ?? []).filter((v) => v.isActive),
    [shop?.vouchers],
  );

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.status === 'PENDING'),
    [proposals],
  );

  const historyProposals = useMemo(
    () =>
      proposals.filter(
        (p) =>
          p.status === 'APPROVED' ||
          p.status === 'ROLLED_BACK' ||
          p.status === 'AUTO_STOPPED',
      ),
    [proposals],
  );

  function getSelectedOption(prop: ActionProposalDto) {
    const key =
      optionChoice[prop.id] ??
      (prop.selectedOptionKey as 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY' | undefined) ??
      prop.strategyOptions[0]?.key ??
      'OPTION_A_MARGIN';
    return prop.strategyOptions.find((o) => o.key === key) ?? prop.strategyOptions[0] ?? null;
  }

  function getChosenProductIds(prop: ActionProposalDto): string[] {
    return (
      selectedProdIds[prop.id] ?? prop.targetProducts.map((tp) => tp.productId)
    );
  }

  function getEnabledStepKeys(prop: ActionProposalDto): string[] {
    return (
      enabledSteps[prop.id] ??
      prop.steps.filter((s) => s.enabled).map((s) => s.stepKey)
    );
  }

  function getStopLoss(prop: ActionProposalDto): StopLossRuleDto {
    return stopLossByProp[prop.id] ?? prop.stopLossRule ?? DEFAULT_STOP_LOSS;
  }

  async function handleGeneratePlaybook() {
    if (seasonKey === 'CUSTOM' && !customSeasonLabel.trim()) {
      setFeedback({
        type: 'err',
        text: 'Vui lòng nhập tên chủ đề chiến dịch riêng trước khi tạo kế hoạch.',
      });
      return;
    }

    setGenerating(true);
    setFeedback(null);
    try {
      const created = await generateSellerPlaybook(
        token,
        {
          shopId: shop?.id,
          seasonKey,
          customSeasonLabel: seasonKey === 'CUSTOM' ? customSeasonLabel.trim() : null,
          enableWebSearch,
        },
        { shop, products, orders, reviews },
      );
      setProposals((prev) => [created, ...prev]);
      setSubTab('queue');
      setFeedback({
        type: 'ok',
        text: `Đã tạo kế hoạch chiến dịch 4 bước "${created.title}" kèm Phương án A/B, Ngưỡng bảo vệ lợi nhuận và Số liệu chi tiết.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không lập được kế hoạch chiến dịch.',
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleApproveProposal(prop: ActionProposalDto) {
    if (prop.touchesHardSpecs && !specConfirmedByProp[prop.id]) {
      setFeedback({
        type: 'err',
        text: 'Đề xuất có chạm thông số sản phẩm: Vui lòng tick xác nhận ô Lưu ý bên dưới trước khi Duyệt.',
      });
      return;
    }

    const opt = getSelectedOption(prop);
    const discVal = Math.min(
      30,
      Math.max(0, discountOverrides[prop.id] ?? opt?.discountValue ?? 10),
    );
    const minOrdVal = minOrderOverrides[prop.id] ?? opt?.minOrderValue ?? 199000;
    const stopLossRule = getStopLoss(prop);
    const enabledStepKeys = getEnabledStepKeys(prop);
    const chosenIds = getChosenProductIds(prop);

    setBusyId(prop.id);
    setFeedback(null);
    try {
      const updated = await approveSellerActionProposal(token, prop.id, {
        selectedOptionKey: opt?.key,
        enabledStepKeys,
        selectedProductIds: chosenIds,
        overrideDiscountValue: discVal,
        overrideMinOrderValue: minOrdVal,
        overrideReorderQty: reorderOverrides[prop.id],
        pauseConflictingVoucherCodes: pausedVouchers[prop.id] ?? [],
        stopLossRule,
        specMutationConfirmed: Boolean(specConfirmedByProp[prop.id]),
      });
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? updated : p)));
      setFeedback({
        type: 'ok',
        text: `Đã phê duyệt & áp dụng "${updated.title}"! Hệ thống đã lưu bản sao để bạn hoàn tác bất cứ lúc nào.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Phê duyệt đề xuất thất bại.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRollbackProposal(prop: ActionProposalDto) {
    setBusyId(prop.id);
    setFeedback(null);
    try {
      const rolled = await rollbackSellerActionProposal(token, prop.id);
      setProposals((prev) => prev.map((p) => (p.id === prop.id ? rolled : p)));
      setFeedback({
        type: 'ok',
        text: `Đã hoàn tác các thay đổi của "${rolled.title}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Hoàn tác thất bại.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveAutopilot() {
    setSavingAutopilot(true);
    setFeedback(null);
    try {
      const saved = await updateSellerAutopilotConfig(token, autopilot);
      setAutopilot(saved);
      setFeedback({
        type: 'ok',
        text: 'Đã lưu cấu hình 3 Cấp độ Tự hành (Autopilot Tiers) cho gian hàng!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không lưu được cấu hình Autopilot.',
      });
    } finally {
      setSavingAutopilot(false);
    }
  }

  return (
    <div className="sc-stack-col">
      {feedback && (
        <div
          role="status"
          className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle size={17} weight="fill" />
          ) : (
            <WarningCircle size={17} weight="fill" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Multi-Season Campaign Generator Bar (`S5-M5`, `D-052`) */}
      <section className="sc-panel sc-ac-generator-panel">
        <div className="sc-panel-head">
          <div>
            <h2>
              <Sparkle size={18} weight="fill" color="#2563eb" /> Tạo Kế Hoạch Chiến Dịch
              Bán Hàng (4 Bước)
            </h2>
            <p>
              Chọn dịp lễ hoặc tự nhập chủ đề → Hệ thống tự gom 3–6 sản phẩm phù hợp, viết mô tả,
              gợi ý mã giảm giá an toàn lợi nhuận &amp; gắn lên trang Shop
            </p>
          </div>
          <label className="sc-toggle-label">
            <input
              type="checkbox"
              checked={enableWebSearch}
              onChange={(e) => setEnableWebSearch(e.target.checked)}
            />
            <Globe size={15} weight="duotone" />
            <span>Tham khảo xu hướng tìm kiếm</span>
          </label>
        </div>

        <div className="sc-season-chips">
          {SEASON_CHIPS.map((sc) => (
            <button
              key={sc.key}
              type="button"
              className={`sc-season-chip ${seasonKey === sc.key ? 'is-active' : ''}`}
              onClick={() => setSeasonKey(sc.key)}
            >
              <span>{sc.icon}</span>
              <span>{sc.label}</span>
            </button>
          ))}
        </div>

        <div className="sc-ac-gen-actions">
          {seasonKey === 'CUSTOM' && (
            <input
              className="sc-input"
              placeholder="Nhập tên dịp/chủ đề (VD: Sinh nhật Shop 3 Tuổi, Tựu trường...)"
              value={customSeasonLabel}
              onChange={(e) => setCustomSeasonLabel(e.target.value)}
            />
          )}
          <button
            type="button"
            disabled={generating}
            className="seller-btn-primary"
            onClick={() => void handleGeneratePlaybook()}
          >
            <Lightning size={16} weight="fill" />
            {generating ? 'Đang lập kế hoạch 4 bước...' : 'Tạo Kế Hoạch Chiến Dịch Ngay'}
          </button>
        </div>
      </section>

      {/* Khu C Sub-Tabs */}
      <div className="seller-filter-pills">
        <button
          type="button"
          className={`seller-filter-pill ${subTab === 'queue' ? 'is-active' : ''}`}
          onClick={() => setSubTab('queue')}
        >
          <span>Hàng đợi Kế hoạch &amp; Đề xuất</span>
          <span className="seller-filter-count">{pendingProposals.length}</span>
        </button>
        <button
          type="button"
          className={`seller-filter-pill ${subTab === 'autopilot' ? 'is-active' : ''}`}
          onClick={() => setSubTab('autopilot')}
        >
          <Robot size={15} weight="duotone" />
          <span>Cài đặt Tự động hóa</span>
        </button>
        <button
          type="button"
          className={`seller-filter-pill ${subTab === 'history' ? 'is-active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          <ClockCounterClockwise size={15} weight="duotone" />
          <span>Lịch sử &amp; Hiệu quả 7 Ngày</span>
          <span className="seller-filter-count">{historyProposals.length}</span>
        </button>
      </div>

      {/* Sub-Tab 1: Pending Proposals & 4-Step Playbooks */}
      {subTab === 'queue' && (
        <div className="sc-stack-col">
          {loading && proposals.length === 0 ? (
            <div className="sc-panel">
              <p className="sc-muted-text">Đang tải hàng đợi đề xuất hành động...</p>
            </div>
          ) : pendingProposals.length === 0 ? (
            <div className="sc-empty-box">
              <Sparkle size={34} weight="duotone" />
              <strong>Chưa còn đề xuất đang chờ duyệt</strong>
              <p>Hãy chọn một dịp lễ bên trên để hệ thống tạo kế hoạch chiến dịch mới.</p>
            </div>
          ) : (
            pendingProposals.map((prop) => {
              const selectedOpt = getSelectedOption(prop);
              const chosenIds = getChosenProductIds(prop);
              const activeSteps = getEnabledStepKeys(prop);
              const curDiscount =
                discountOverrides[prop.id] ?? selectedOpt?.discountValue ?? 12;
              const curMinOrd =
                minOrderOverrides[prop.id] ?? selectedOpt?.minOrderValue ?? 199000;
              const stopLoss = getStopLoss(prop);
              const activeSeoIdx = seoTabIndex[prop.id] ?? 0;
              const activeSeoProd = prop.targetProducts[activeSeoIdx] ?? prop.targetProducts[0];
              const isBusy = busyId === prop.id;

              const baseProjectedCash =
                selectedOpt?.projectedCashRecoveredVnd ?? prop.estimatedImpactVnd;
              const scaleFactor =
                prop.targetProducts.length > 0
                  ? chosenIds.length / prop.targetProducts.length
                  : 1;
              const discRatio =
                selectedOpt && selectedOpt.discountValue > 0
                  ? 0.65 + (curDiscount / selectedOpt.discountValue) * 0.35
                  : 1;
              const liveProjectedCash = Math.round(baseProjectedCash * scaleFactor * discRatio);

              return (
                <article key={prop.id} className="sc-panel sc-ac-card">
                  <div className="sc-panel-head">
                    <div>
                      <div className="sc-ac-badges-row">
                        <span className="sc-inv-pill is-indigo">{prop.type}</span>
                        {prop.seasonKey && (
                          <span className="sc-soft-badge">Dịp: {prop.seasonKey}</span>
                        )}
                        <span
                          className={`sc-conf-pill is-${prop.confidenceLevel.toLowerCase()}`}
                        >
                          Độ tin cậy: {CONFIDENCE_TEXT[prop.confidenceLevel]}
                        </span>
                      </div>
                      <h3>{prop.title}</h3>
                      <p>{prop.summary}</p>
                    </div>

                    <div className="sc-ac-impact-box">
                      <span>Tác động / Thu hồi dự kiến</span>
                      <strong>+{formatVnd(liveProjectedCash)}</strong>
                      <button
                        type="button"
                        className="seller-refresh-btn"
                        onClick={() => setXrayTarget(prop)}
                      >
                        <Eye size={14} weight="bold" /> Xem Bằng Chứng Gốc (X-Ray)
                      </button>
                    </div>
                  </div>

                  {/* Option A vs Option B Switcher */}
                  {prop.strategyOptions.length > 0 && (
                    <div className="sc-ac-section">
                      <strong>Chọn Chiến lược: Phương án A vs Phương án B</strong>
                      <div className="sc-ac-options-grid">
                        {prop.strategyOptions.map((opt) => {
                          const isChosen = selectedOpt?.key === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              className={`sc-ac-option-btn ${isChosen ? 'is-selected' : ''}`}
                              onClick={() => {
                                setOptionChoice((prev) => ({
                                  ...prev,
                                  [prop.id]: opt.key,
                                }));
                                setDiscountOverrides((prev) => ({
                                  ...prev,
                                  [prop.id]: opt.discountValue,
                                }));
                                setMinOrderOverrides((prev) => ({
                                  ...prev,
                                  [prop.id]: opt.minOrderValue,
                                }));
                              }}
                            >
                              <div className="sc-ac-opt-head">
                                <strong>{opt.label}</strong>
                                <code>{opt.voucherCode}</code>
                              </div>
                              <span>
                                Giảm {opt.discountValue}% · Đơn từ{' '}
                                {formatVnd(opt.minOrderValue)} · Giữ biên{' '}
                                <b>{opt.marginPreservedPercent}%</b>
                              </span>
                              <small>
                                Xả dự kiến {opt.projectedUnitsCleared} sp · Thu hồi{' '}
                                <b>{formatVnd(opt.projectedCashRecoveredVnd)}</b>
                              </small>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Multi-Product Basket + Quick SEO Tabs (`SP 1 | SP 2 | SP 3`) */}
                  {prop.targetProducts.length > 0 && (
                    <div className="sc-ac-section">
                      <strong>
                        Rổ Sản phẩm tham gia ({chosenIds.length}/{prop.targetProducts.length} SP)
                      </strong>
                      <div className="sc-ac-prod-list">
                        {prop.targetProducts.map((tp) => {
                          const checked = chosenIds.includes(tp.productId);
                          return (
                            <label key={tp.productId} className="sc-ac-prod-check">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedProdIds((prev) => {
                                    const cur = getChosenProductIds(prop);
                                    const next = e.target.checked
                                      ? [...new Set([...cur, tp.productId])]
                                      : cur.filter((id) => id !== tp.productId);
                                    return { ...prev, [prop.id]: next };
                                  });
                                }}
                              />
                              <div>
                                <b>{tp.productName}</b>
                                <span>
                                  {tp.role === 'MAIN_OVERSTOCK'
                                    ? 'SP Chủ lực xả tồn'
                                    : 'Món nhỏ kéo AOV'}{' '}
                                  · SKU tham gia: <code>{tp.eligibleSkus.join(', ')}</code>
                                  {tp.excludedLowStockSkus.length > 0 && (
                                    <em className="sc-text-danger">
                                      {' '}
                                      (Đã loại SKU tồn thấp &le; 5:{' '}
                                      {tp.excludedLowStockSkus.join(', ')})
                                    </em>
                                  )}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {activeSeoProd && (
                        <div className="sc-ac-seo-box">
                          <div className="sc-ac-seo-tabs">
                            {prop.targetProducts.map((tp, idx) => (
                              <button
                                key={tp.productId}
                                type="button"
                                className={`sc-mini-btn ${
                                  activeSeoIdx === idx ? 'is-dark' : ''
                                }`}
                                onClick={() =>
                                  setSeoTabIndex((prev) => ({ ...prev, [prop.id]: idx }))
                                }
                              >
                                SP {idx + 1}
                              </button>
                            ))}
                          </div>
                          <div>
                            <small>Tiêu đề SEO đề xuất:</small>
                            <strong>{activeSeoProd.proposedSeoTitle}</strong>
                            <p>{activeSeoProd.proposedDescriptionPatch}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4 Steps Checkboxes & Live Parameter Tuning */}
                  <div className="sc-ac-two-cols">
                    <div className="sc-ac-section">
                      <strong>Các bước thực thi (Tick bật/tắt từng bước)</strong>
                      <div className="sc-ac-steps-list">
                        {prop.steps.map((st) => {
                          const isOn = activeSteps.includes(st.stepKey);
                          return (
                            <label key={st.stepKey} className="sc-ac-step-item">
                              <input
                                type="checkbox"
                                checked={isOn}
                                onChange={(e) => {
                                  setEnabledSteps((prev) => {
                                    const cur = getEnabledStepKeys(prop);
                                    const next = e.target.checked
                                      ? [...new Set([...cur, st.stepKey])]
                                      : cur.filter((k) => k !== st.stepKey);
                                    return { ...prev, [prop.id]: next };
                                  });
                                }}
                              />
                              <div>
                                <b>{st.title}</b>
                                <span>{st.detail}</span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="sc-ac-section">
                      <strong>
                        <SlidersHorizontal size={14} weight="bold" /> Chỉnh thông số trực tiếp
                        &amp; Cầu chì Stop-Loss
                      </strong>
                      <div className="sc-form-grid">
                        {prop.strategyOptions.length > 0 && (
                          <>
                            <div className="sc-field">
                              <label>% Giảm giá (Khóa trần &le; 30%)</label>
                              <input
                                type="number"
                                min={0}
                                max={30}
                                className="sc-input is-sm"
                                value={curDiscount}
                                onChange={(e) =>
                                  setDiscountOverrides((prev) => ({
                                    ...prev,
                                    [prop.id]: Math.min(
                                      30,
                                      Math.max(0, Number(e.target.value)),
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <div className="sc-field">
                              <label>Đơn tối thiểu áp mã (₫)</label>
                              <input
                                type="number"
                                min={0}
                                step={10000}
                                className="sc-input is-sm"
                                value={curMinOrd}
                                onChange={(e) =>
                                  setMinOrderOverrides((prev) => ({
                                    ...prev,
                                    [prop.id]: Math.max(0, Number(e.target.value)),
                                  }))
                                }
                              />
                            </div>
                          </>
                        )}

                        {prop.type === 'INVENTORY_RESTOCK' && (
                          <div className="sc-field">
                            <label>Số lượng nhập bổ sung (sp)</label>
                            <input
                              type="number"
                              min={1}
                              className="sc-input is-sm"
                              value={reorderOverrides[prop.id] ?? 15}
                              onChange={(e) =>
                                setReorderOverrides((prev) => ({
                                  ...prev,
                                  [prop.id]: Math.max(1, Number(e.target.value)),
                                }))
                              }
                            />
                          </div>
                        )}

                        <div className="sc-field">
                          <label>Cầu chì Stop-Loss: Tồn đáy tự ngắt (sp)</label>
                          <input
                            type="number"
                            min={1}
                            className="sc-input is-sm"
                            value={stopLoss.minRemainingStockThreshold}
                            onChange={(e) =>
                              setStopLossByProp((prev) => ({
                                ...prev,
                                [prop.id]: {
                                  ...stopLoss,
                                  minRemainingStockThreshold: Math.max(
                                    1,
                                    Number(e.target.value),
                                  ),
                                },
                              }))
                            }
                          />
                        </div>

                        <div className="sc-field">
                          <label>Cầu chì Stop-Loss: Trần tiền giảm (₫)</label>
                          <input
                            type="number"
                            min={100000}
                            step={100000}
                            className="sc-input is-sm"
                            value={stopLoss.maxTotalDiscountBudgetVnd}
                            onChange={(e) =>
                              setStopLossByProp((prev) => ({
                                ...prev,
                                [prop.id]: {
                                  ...stopLoss,
                                  maxTotalDiscountBudgetVnd: Math.max(
                                    100000,
                                    Number(e.target.value),
                                  ),
                                },
                              }))
                            }
                          />
                        </div>
                      </div>

                      <label className="sc-toggle-label" style={{ marginTop: 8 }}>
                        <input
                          type="checkbox"
                          checked={stopLoss.autoFreezeOnQualitySpike}
                          onChange={(e) =>
                            setStopLossByProp((prev) => ({
                              ...prev,
                              [prop.id]: {
                                ...stopLoss,
                                autoFreezeOnQualitySpike: e.target.checked,
                              },
                            }))
                          }
                        />
                        <span>Tự thắng phanh ngắt đẩy bán nếu review 1–2★ tăng đột biến</span>
                      </label>
                    </div>
                  </div>

                  {/* Pre-Flight Conflict Check (`S5-M5`) */}
                  {(prop.preFlightConflicts.length > 0 || activeShopVouchers.length > 0) && (
                    <div className="sc-preflight-box">
                      <strong>
                        <Ticket size={15} weight="fill" /> Kiểm tra Xung đột Pre-Flight
                      </strong>
                      {prop.preFlightConflicts.map((c, idx) => (
                        <p key={idx}>{c}</p>
                      ))}
                      {activeShopVouchers.length > 0 && (
                        <div className="sc-preflight-vouchers">
                          <span>Chọn mã cũ muốn tạm tắt để tránh cộng dồn:</span>
                          {activeShopVouchers.map((v) => {
                            const pausedList = pausedVouchers[prop.id] ?? [];
                            const isPaused = pausedList.includes(v.code);
                            return (
                              <label key={v.code} className="sc-toggle-label">
                                <input
                                  type="checkbox"
                                  checked={isPaused}
                                  onChange={(e) =>
                                    setPausedVouchers((prev) => ({
                                      ...prev,
                                      [prop.id]: e.target.checked
                                        ? [...pausedList, v.code]
                                        : pausedList.filter((code) => code !== v.code),
                                    }))
                                  }
                                />
                                <span>
                                  Tạm tắt <code>{v.code}</code>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Red Guardrail Confirmation for Hard Specs (`D-051`) */}
                  {prop.touchesHardSpecs && (
                    <div className="sc-hard-spec-redbox">
                      <div className="sc-hard-spec-head">
                        <ShieldWarning size={17} weight="fill" />
                        <strong>Lưu ý quan trọng: Nội dung có chạm thông số sản phẩm</strong>
                      </div>
                      <p>
                        {prop.hardSpecWarning ||
                          'Đề xuất sửa nội dung thông số kỹ thuật/chất liệu/thành phần. Chủ shop bắt buộc đối chiếu nhãn gốc trước khi áp dụng.'}
                      </p>
                      <label className="sc-hard-spec-check">
                        <input
                          type="checkbox"
                          checked={Boolean(specConfirmedByProp[prop.id])}
                          onChange={(e) =>
                            setSpecConfirmedByProp((prev) => ({
                              ...prev,
                              [prop.id]: e.target.checked,
                            }))
                          }
                        />
                        <span>
                          Tôi xác nhận các thông số cứng đã khớp 100% tem nhãn thực tế
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="sc-ac-footer">
                    <span className="sc-muted-text">
                      <LockKey size={14} weight="fill" /> Phê duyệt sẽ lưu bản sao để Hoàn tác 1
                      chạm bất cứ lúc nào.
                    </span>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {onJumpReviews && prop.type === 'CRISIS_REPLY_BATCH' && (
                        <button
                          type="button"
                          className="seller-refresh-btn"
                          onClick={onJumpReviews}
                        >
                          Mở Hàng đợi Review
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          (prop.touchesHardSpecs && !specConfirmedByProp[prop.id]) ||
                          activeSteps.length === 0
                        }
                        className="seller-btn-primary"
                        onClick={() => void handleApproveProposal(prop)}
                      >
                        <CheckCircle size={16} weight="bold" />
                        {isBusy ? 'Đang thực thi...' : 'Phê duyệt & Thực thi'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Sub-Tab 2: 3-Tier Autopilot Settings */}
      {subTab === 'autopilot' && (
        <section className="sc-panel sc-stack-col">
          <div className="sc-panel-head">
            <div>
              <h2>Cấu hình 3 Cấp độ Tự hành (Autopilot Tiers · S5-M5)</h2>
              <p>
                Tầng 1 tự cảm ơn review 5★ (chống spam), Tầng 2 chờ duyệt thủ công, Tầng 3
                cầu chì tự thắng phanh khi phát hiện tăng đánh giá lỗi
              </p>
            </div>
            <button
              type="button"
              disabled={savingAutopilot}
              className="seller-btn-primary"
              onClick={() => void handleSaveAutopilot()}
            >
              <CheckCircle size={15} weight="bold" />
              {savingAutopilot ? 'Đang lưu...' : 'Lưu cấu hình Autopilot'}
            </button>
          </div>

          <div className="sc-autopilot-tiers">
            <label className="sc-channel-card">
              <div>
                <strong>Tầng 1 · Tự động cảm ơn đánh giá 5★ (Rate-Limit &amp; Đổi câu chữ)</strong>
                <span>
                  Chỉ áp dụng với đánh giá 5★ tin cậy không có từ khóa khiếu nại ẩn; tối đa{' '}
                  {autopilot.maxAutoRepliesPerHour} phản hồi/giờ
                </span>
              </div>
              <input
                type="checkbox"
                checked={autopilot.tier1AutoThankFiveStar}
                onChange={(e) =>
                  setAutopilot((prev) => ({
                    ...prev,
                    tier1AutoThankFiveStar: e.target.checked,
                  }))
                }
              />
            </label>

            <div className="sc-field" style={{ maxWidth: 280 }}>
              <label htmlFor="ap-max-rate">Giới hạn phản hồi tự động / giờ (Tầng 1)</label>
              <input
                id="ap-max-rate"
                type="number"
                min={1}
                max={60}
                className="sc-input is-sm"
                value={autopilot.maxAutoRepliesPerHour}
                onChange={(e) =>
                  setAutopilot((prev) => ({
                    ...prev,
                    maxAutoRepliesPerHour: Math.max(1, Math.min(60, Number(e.target.value))),
                  }))
                }
              />
            </div>

            <label className="sc-channel-card">
              <div>
                <strong>Tầng 2 · Xếp hàng Staging chờ Chủ shop phê duyệt (Human-in-the-loop)</strong>
                <span>
                  Mọi bản vá giá, mô tả, Playbook chiến dịch &amp; trả lời review 1–4★ bắt buộc
                  qua tay Chủ shop duyệt
                </span>
              </div>
              <input
                type="checkbox"
                checked={autopilot.tier2StagingEnabled}
                onChange={(e) =>
                  setAutopilot((prev) => ({
                    ...prev,
                    tier2StagingEnabled: e.target.checked,
                  }))
                }
              />
            </label>

            <label className="sc-channel-card">
              <div>
                <strong>
                  <Flame size={15} weight="fill" color="#e11d48" /> Tầng 3 · Cầu chì tự thắng
                  phanh ngắt đẩy bán (Quality Spike Brake)
                </strong>
                <span>
                  Tự động ngắt chiến dịch đẩy bán &amp; tạm đóng Voucher nếu đánh giá 1–2★ lỗi
                  sản phẩm tăng bất thường
                </span>
              </div>
              <input
                type="checkbox"
                checked={autopilot.autoFreezePromoOnQualitySpike}
                onChange={(e) =>
                  setAutopilot((prev) => ({
                    ...prev,
                    autoFreezePromoOnQualitySpike: e.target.checked,
                  }))
                }
              />
            </label>
          </div>

          <div className="sc-sub-block">
            <h3>Nhật ký Kiểm soát Vi phạm &amp; Tự thắng phanh</h3>
            {(autopilot.recentAuditLogs ?? []).length === 0 ? (
              <p className="sc-muted-text">Chưa có sự kiện chặn vi phạm nào được ghi nhận.</p>
            ) : (
              <div className="sc-table-scroll">
                <table className="sc-table">
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Hành động</th>
                      <th>Lý do bảo vệ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {autopilot.recentAuditLogs!.map((log, i) => (
                      <tr key={i}>
                        <td>{new Date(log.timestamp).toLocaleString('vi-VN')}</td>
                        <td>
                          <code>{log.action}</code>
                        </td>
                        <td>{log.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sub-Tab 3: History, 7-Day Before-After & Full Rollback */}
      {subTab === 'history' && (
        <div className="sc-stack-col">
          {historyProposals.length === 0 ? (
            <div className="sc-empty-box">
              <ClockCounterClockwise size={34} weight="duotone" />
              <strong>Chưa có lịch sử chiến dịch đã thực thi</strong>
              <p>
                Sau khi bạn bấm “Phê duyệt &amp; Thực thi” ở Hàng đợi, chỉ số đo 7 ngày Trước–Sau
                và nút Hoàn tác 1 chạm sẽ hiện tại đây.
              </p>
            </div>
          ) : (
            historyProposals.map((prop) => (
              <article key={prop.id} className="sc-panel sc-ac-history-card">
                <div className="sc-panel-head">
                  <div>
                    <div className="sc-ac-badges-row">
                      <span
                        className={`sc-inv-pill ${
                          prop.status === 'APPROVED'
                            ? 'is-ok'
                            : prop.status === 'AUTO_STOPPED'
                              ? 'is-danger'
                              : 'is-muted'
                        }`}
                      >
                        {prop.status}
                      </span>
                      {prop.approvedAt && (
                        <small className="sc-muted-text">
                          Duyệt lúc {new Date(prop.approvedAt).toLocaleString('vi-VN')}
                        </small>
                      )}
                    </div>
                    <h3>{prop.title}</h3>
                    <p>{prop.summary}</p>
                  </div>

                  {prop.status === 'APPROVED' && (
                    <button
                      type="button"
                      disabled={busyId === prop.id}
                      className="seller-btn-dark"
                      onClick={() => void handleRollbackProposal(prop)}
                    >
                      <ArrowCounterClockwise size={15} weight="bold" />
                      {busyId === prop.id ? 'Đang hoàn tác...' : 'Hoàn tác (Rollback)'}
                    </button>
                  )}
                </div>

                {prop.postActionMetrics && (
                  <div className="sc-before-after-grid">
                    <div className="sc-ba-metric">
                      <span>Listing Health Score</span>
                      <strong>
                        {prop.postActionMetrics.healthScoreBefore} →{' '}
                        <em className="sc-text-ok">{prop.postActionMetrics.healthScoreAfter}/100</em>
                      </strong>
                    </div>
                    <div className="sc-ba-metric">
                      <span>Sản lượng bán (7 ngày Trước → Sau)</span>
                      <strong>
                        {prop.postActionMetrics.unitsSoldBefore7d} sp →{' '}
                        <em className="sc-text-ok">
                          {prop.postActionMetrics.unitsSoldAfter7d} sp
                        </em>
                      </strong>
                    </div>
                    <div className="sc-ba-metric">
                      <span>Tỷ lệ review tiêu cực (7N Trước → Sau)</span>
                      <strong>
                        {prop.postActionMetrics.negativeRateBeforePercent}% →{' '}
                        <em className="sc-text-ok">
                          {prop.postActionMetrics.negativeRateAfterPercent}%
                        </em>
                      </strong>
                    </div>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* Evidence X-Ray Drawer / Modal */}
      {xrayTarget && (
        <div
          className="sc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Hộp Bằng Chứng Gốc X-Ray"
          onClick={(e) => {
            if (e.target === e.currentTarget) setXrayTarget(null);
          }}
        >
          <div className="sc-xray-modal">
            <div className="sc-panel-head">
              <div>
                <span className="sc-soft-badge">Truy vết Bằng Chứng Gốc (X-Ray)</span>
                <h3>{xrayTarget.title}</h3>
              </div>
              <button
                type="button"
                className="seller-refresh-btn"
                onClick={() => setXrayTarget(null)}
                aria-label="Đóng X-Ray"
              >
                <X size={15} weight="bold" />
              </button>
            </div>

            <div className="sc-xray-stats">
              <div>
                <Package size={16} weight="duotone" />
                <span>Đơn đã quét:</span>
                <strong>{xrayTarget.evidenceXray.ordersAnalyzed}</strong>
              </div>
              <div>
                <ShieldCheck size={16} weight="fill" color="#059669" />
                <span>Đánh giá xác thực đã phân tích:</span>
                <strong>{xrayTarget.evidenceXray.reviewsAnalyzed}</strong>
              </div>
            </div>

            <div className="sc-xray-block">
              <strong>Chỉ số định lượng căn cứ:</strong>
              <ul>
                {xrayTarget.evidenceXray.keyMetrics.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>

            {xrayTarget.evidenceXray.sampleReviews.length > 0 && (
              <div className="sc-xray-block">
                <strong>Trích dẫn bình luận thật của khách hàng:</strong>
                <div className="sc-xray-quotes">
                  {xrayTarget.evidenceXray.sampleReviews.map((sr) => (
                    <blockquote key={sr.reviewId}>
                      <span>{sr.rating}★</span> “{sr.excerpt}”
                    </blockquote>
                  ))}
                </div>
              </div>
            )}

            {xrayTarget.evidenceXray.webSources.length > 0 && (
              <div className="sc-xray-block">
                <strong>Nguồn xu hướng Google Search Grounding:</strong>
                <ul className="sc-xray-links">
                  {xrayTarget.evidenceXray.webSources.map((ws, i) => (
                    <li key={i}>
                      <a href={ws.url} target="_blank" rel="noreferrer">
                        <Globe size={14} /> {ws.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="sc-info-banner">
              <Info size={16} weight="fill" />
              <span>
                Số liệu được tổng hợp trực tiếp từ đơn hàng &amp; đánh giá thật của gian hàng.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
