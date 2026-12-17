import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/seller-campaign-wizard.css';
import '../../styles/seller-ai-suite.css';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  ArrowSquareOut,
  Camera,
  CaretDown,
  CaretUp,
  ChatCircleText,
  Check,
  CheckCircle,
  Globe,
  GraduationCap,
  Lightning,
  Package,
  PaintBrushBroad,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Star,
  Storefront,
  Tag,
  TrendDown,
  TrendUp,
  WarningCircle,
} from '@phosphor-icons/react';
import { buildShopPath, formatVnd } from '../../services/catalogApi';
import {
  publishSellerReviewReply,
  approveSellerActionProposal,
  fetchSellerActionProposals,
  generateSellerPlaybook as createSellerCampaign,
  rollbackSellerActionProposal,
  ActionProposalDto as PersistedCampaign,
  SeasonKey,
  SellerProductDto,
  SellerReviewItemDto,
  SellerShopDto,
  updateSellerProduct,
} from '../../services/sellerApi';
import { SellerInventoryCommandCenter } from './SellerInventoryCommandCenter';
import {
  ActionProposalDto,
  CompetitiveRadarResponseDto,
  fetchSellerCompetitiveRadar,
  fetchSellerInventoryOptimize,
  fetchSellerListingDoctor,
  generateSellerPlaybook,
  ModularListingFixDto,
  PlaybookSeoResearchResponseDto,
  researchSellerPlaybookSeo,
  SellerAiInventoryResponseDto,
  SellerCanvasTab,
  SellerListingDoctorResponseDto,
} from '../../services/sellerSidekickApi';

interface EditableSeoDraft {
  title: string;
  descPatch: string;
  keywordsUsed: string[];
  touchesHardSpecs: boolean;
  hardSpecWarning: string | null;
}

const CAMPAIGN_DESC_MARKER = '\n\n[Ưu đãi Chiến dịch]';

function stripOldSeasonPrefix(name: string): string {
  return name.replace(/^(?:\[[^\]]{2,36}\]\s*)+/, '').trim() || name.trim();
}

function mergeCampaignDescription(origDesc: string, patch: string): string {
  const cleanPatch = patch.trim();
  if (!cleanPatch) return origDesc;
  const idx = origDesc.indexOf(CAMPAIGN_DESC_MARKER);
  const base = (idx >= 0 ? origDesc.slice(0, idx) : origDesc).trimEnd();
  return `${base}${CAMPAIGN_DESC_MARKER}\n${cleanPatch}`.slice(0, 4800);
}

interface SellerIntelligenceCanvasProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  reviews?: SellerReviewItemDto[];
  activeTab: SellerCanvasTab;
  onChangeTab: (tab: SellerCanvasTab) => void;
  inventoryData: SellerAiInventoryResponseDto | null;
  onInventoryChange: (data: SellerAiInventoryResponseDto) => void;
  playbookData: ActionProposalDto | null;
  onPlaybookChange: (data: ActionProposalDto) => void;
  doctorData: SellerListingDoctorResponseDto | null;
  onDoctorChange: (data: SellerListingDoctorResponseDto) => void;
  radarData: CompetitiveRadarResponseDto | null;
  onRadarChange: (data: CompetitiveRadarResponseDto) => void;
  onRefreshWorkspace: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onOpenDecoration?: () => void;
  onOpenChat?: () => void;
  techMode?: boolean;
  onToggleTechMode?: () => void;
}

const SEASON_PILLS: Array<{ key: SeasonKey; label: string }> = [
  { key: 'TET', label: 'Tết Đinh Mùi' },
  { key: 'BLACK_FRIDAY', label: 'Black Friday' },
  { key: 'NOEL', label: 'Noel' },
  { key: 'HALLOWEEN', label: 'Halloween' },
  { key: 'SUMMER', label: 'Mùa Hè' },
  { key: 'CUSTOM', label: 'Tự chọn' },
];

const ASPECT_LABEL_VI: Record<string, string> = {
  quality: 'Chất lượng tổng thể',
  colour_accuracy: 'Đúng màu sắc',
  color_accuracy: 'Đúng màu sắc',
  price: 'Mức giá hợp lý',
  packaging: 'Đóng gói cẩn thận',
  delivery: 'Giao hàng nhanh',
  seller_service: 'Tư vấn & CSKH',
  fit_and_sizing: 'Kích cỡ & phom dáng',
  size_fit: 'Kích cỡ & phom dáng',
  fabric_material: 'Chất liệu vải',
  material: 'Chất liệu',
  authenticity: 'Hàng chính hãng',
  efficacy: 'Hiệu quả sử dụng',
  texture: 'Kết cấu / thấm nhanh',
  scent: 'Mùi hương',
  hydration: 'Độ dưỡng ẩm',
  longevity: 'Độ bền màu / bám lâu',
  pigmentation: 'Độ lên màu',
  skin_compatibility: 'Độ dịu nhẹ da nhạy cảm',
};

function viAspectLabel(aspect: string, rawLabel?: string): string {
  const key = (aspect || '').trim().toLowerCase();
  if (ASPECT_LABEL_VI[key]) return ASPECT_LABEL_VI[key];
  const raw = (rawLabel || '').trim();
  if (raw && ASPECT_LABEL_VI[raw.toLowerCase()]) return ASPECT_LABEL_VI[raw.toLowerCase()];
  const out = raw || aspect;
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : out;
}

function CompetitiveRadarSvg({
  axes,
  showCategory,
}: {
  axes: CompetitiveRadarResponseDto['axes'];
  showCategory: boolean;
}) {
  if (!axes || axes.length < 3) return null;
  const cx = 200;
  const cy = 136;
  const rMax = 84;
  const n = axes.length;

  const pt = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * rMax;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  };

  const polyOf = (vals: number[]) =>
    vals.map((v, i) => pt(i, v).map((c) => c.toFixed(1)).join(',')).join(' ');

  return (
    <svg
      viewBox="0 0 400 272"
      role="img"
      aria-label="Biểu đồ Radar so sánh 8 tiêu chí gian hàng với trung bình ngành"
      className="sai-radar-svg"
    >
      <title>Biểu đồ Radar so sánh 8 tiêu chí gian hàng với trung bình ngành</title>
      {[25, 50, 75, 100].map((ring) => (
        <polygon
          key={ring}
          points={polyOf(axes.map(() => ring))}
          fill="none"
          stroke="var(--sai-line)"
          strokeWidth="1"
        />
      ))}
      {axes.map((ax, i) => {
        const [x2, y2] = pt(i, 100);
        const [lx, ly] = pt(i, 122);
        return (
          <g key={ax.aspect}>
            <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="var(--sai-line)" strokeWidth="1" />
            <text
              x={lx}
              y={ly + 4}
              textAnchor={lx < cx - 14 ? 'end' : lx > cx + 14 ? 'start' : 'middle'}
              fontSize="11"
              fontWeight="600"
              fill="var(--sai-muted)"
            >
              {viAspectLabel(ax.aspect, ax.labelVi)}
            </text>
          </g>
        );
      })}
      {showCategory && (
        <polygon
          points={polyOf(axes.map((a) => a.categoryAvgPercent ?? 70))}
          fill="var(--sai-chart-base-area)"
          stroke="var(--sai-chart-base)"
          strokeDasharray="4 3"
          strokeWidth="1.6"
        />
      )}
      <polygon
        points={polyOf(axes.map((a) => a.shopScorePercent))}
        fill="var(--sai-chart-area)"
        stroke="var(--sai-chart-line)"
        strokeWidth="2.4"
      />
      {axes.map((ax, i) => {
        const [px, py] = pt(i, ax.shopScorePercent);
        return (
          <circle
            key={`dot-${ax.aspect}`}
            cx={px}
            cy={py}
            r="3.5"
            fill="var(--sai-chart-line)"
            stroke="var(--sai-surface)"
            strokeWidth="1.4"
          />
        );
      })}
    </svg>
  );
}

export function SellerIntelligenceCanvas({
  token,
  shop,
  products,
  reviews = [],
  activeTab,
  onChangeTab,
  inventoryData,
  onInventoryChange,
  playbookData,
  onPlaybookChange,
  doctorData,
  onDoctorChange,
  radarData,
  onRadarChange,
  onRefreshWorkspace,
  onFeedback,
  onOpenDecoration,
  techMode = false,
  onToggleTechMode,
}: SellerIntelligenceCanvasProps) {
  const [loadingTab, setLoadingTab] = useState<SellerCanvasTab | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inventory + Knapsack state
  const [budgetInput, setBudgetInput] = useState<string>('5000000');

  // Playbook states + 3-Step Seller Campaign Wizard + Persistent Snapshot Rollback
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [selectedSeason, setSelectedSeason] = useState<SeasonKey>('TET');
  const [customSeasonTitle, setCustomSeasonTitle] = useState<string>('Sinh Nhật Shop 12.12');
  const [selectedOptKey, setSelectedOptKey] = useState<'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY'>(
    'OPTION_A_MARGIN',
  );
  const [stepEnabled, setStepEnabled] = useState<Record<string, boolean>>({});
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({
    STEP_1_CURATE_SKUS: true,
    STEP_2_VOUCHER_AOV: true,
    STEP_3_BATCH_SEO: false,
    STEP_4_SEASONAL_STAGE: false,
    STEP_5_GUARDRAILS: false,
  });
  const [customProductRoles, setCustomProductRoles] = useState<
    Record<string, 'MAIN_OVERSTOCK' | 'AOV_BOOSTER'>
  >({});
  const [confirmCampaignSpecs, setConfirmCampaignSpecs] = useState(false);
  const [stockFloor, setStockFloor] = useState(10);
  const [discountBudget, setDiscountBudget] = useState(2000000);
  const [voucherDraft, setVoucherDraft] = useState<{
    code: string;
    discountValue: number;
    minOrderValue: number;
    maxDiscountVnd: number;
  }>({
    code: 'SHOPTET10',
    discountValue: 10,
    minOrderValue: 350000,
    maxDiscountVnd: 80000,
  });
  const [seoDrafts, setSeoDrafts] = useState<Record<string, EditableSeoDraft>>({});
  const [seoSpecConfirmed, setSeoSpecConfirmed] = useState<Record<string, boolean>>({});
  const [autoResearchSeo, setAutoResearchSeo] = useState(false);
  const [researchingSeo, setResearchingSeo] = useState(false);
  const [seoResearchResult, setSeoResearchResult] =
    useState<PlaybookSeoResearchResponseDto | null>(null);
  const [stageDraft, setStageDraft] = useState<{
    ribbonText: string;
    campaignTitle: string;
    campaignSubtitle: string;
    dealGridHeadline: string;
  }>({
    ribbonText: '',
    campaignTitle: '',
    campaignSubtitle: '',
    dealGridHeadline: '',
  });
  const [applyingPlaybook, setApplyingPlaybook] = useState(false);
  const [recalculatingAi, setRecalculatingAi] = useState(false);
  const [savedCampaign, setSavedCampaign] = useState<PersistedCampaign | null>(null);
  const pendingCampaign = useRef<{ key: string; proposal: PersistedCampaign } | null>(null);

  // Listing Doctor Master-Detail + Editable Review Replies states
  const [doctorSubTab, setDoctorSubTab] = useState<'LISTINGS' | 'REVIEWS'>('LISTINGS');
  const [selectedDoctorProdId, setSelectedDoctorProdId] = useState<string | null>(null);
  const [specConfirmedMap, setSpecConfirmedMap] = useState<Record<string, boolean>>({});
  const [appliedFixes, setAppliedFixes] = useState<Record<string, boolean>>({});
  const [busyFixKey, setBusyFixKey] = useState<string | null>(null);
  const [repliedReviews, setRepliedReviews] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    let current = true;
    setSavedCampaign(null);
    pendingCampaign.current = null;
    if (shop?.id && activeTab === 'PLAYBOOK') {
      void fetchSellerActionProposals(token, 'ALL').then((data) => {
        if (!current) return;
        setSavedCampaign(data.proposals.find((proposal) =>
          proposal.type === 'SEASONAL_PLAYBOOK' &&
          (proposal.status === 'APPROVED' || proposal.status === 'AUTO_STOPPED'),
        ) ?? null);
      }).catch(() => {
        // Applying and rolling back still report their API errors directly.
      });
    }
    return () => { current = false; };
  }, [shop?.id, token, activeTab]);

  // Identify QUALITY_FREEZE products accurately (from DAC-45 Inventory Intelligence + SkuShield + PreFlight)
  const frozenProductIds = useMemo(() => {
    const set = new Set<string>(
      inventoryData?.systemDirectives.autopilotQualityBrakeProductIds ?? [],
    );
    const blockedDetail =
      playbookData?.preFlightChecks.find((ck) => ck.code === 'QUALITY_BRAKE_BLOCKED')?.detail || '';
    for (const p of products) {
      if (p.reviewSummary?.skuShield?.status === 'WARNING') {
        set.add(p.id);
      } else if (blockedDetail && blockedDetail.includes(p.name)) {
        set.add(p.id);
      }
    }
    return set;
  }, [inventoryData, playbookData, products]);

  const activeShopProducts = useMemo(() => {
    const activeOnly = products.filter((p) => p.status === 'ACTIVE');
    return activeOnly.length > 0 ? activeOnly : products;
  }, [products]);

  const selectedProductIds = useMemo(
    () => activeShopProducts.filter((p) => Boolean(customProductRoles[p.id])).map((p) => p.id),
    [activeShopProducts, customProductRoles],
  );

  const overriddenFrozenIds = useMemo(
    () => selectedProductIds.filter((pid) => frozenProductIds.has(pid)),
    [selectedProductIds, frozenProductIds],
  );

  // Keep default "Tuyển chọn N sản phẩm" hero subtitle synced when seller adds/removes products
  useEffect(() => {
    if (selectedProductIds.length === 0) return;
    setStageDraft((prev) => {
      if (!/Tuyển chọn\s+\d+\s+sản phẩm/i.test(prev.campaignSubtitle)) return prev;
      const updated = prev.campaignSubtitle.replace(
        /Tuyển chọn\s+\d+\s+sản phẩm/i,
        `Tuyển chọn ${selectedProductIds.length} sản phẩm`,
      );
      return updated === prev.campaignSubtitle ? prev : { ...prev, campaignSubtitle: updated };
    });
  }, [selectedProductIds.length]);

  // Sync Playbook UI defaults whenever playbookData changes
  useEffect(() => {
    if (!playbookData) return;
    setSelectedSeason(playbookData.seasonKey);
    const chosenKey = playbookData.selectedOptionKey || 'OPTION_A_MARGIN';
    setSelectedOptKey(chosenKey);

    const nextMap: Record<string, boolean> = {};
    for (const s of playbookData.steps) nextMap[s.stepKey] = s.enabled;
    setStepEnabled(nextMap);

    // Seed Step 1 custom product roles from AI targets
    const roleMap: Record<string, 'MAIN_OVERSTOCK' | 'AOV_BOOSTER'> = {};
    for (const tp of playbookData.targetProducts) {
      roleMap[tp.productId] = tp.role;
    }
    setCustomProductRoles(roleMap);
    setConfirmCampaignSpecs(false);

    // Seed Step 2 editable voucher from recommended option
    const opt =
      playbookData.strategyOptions.find((o) => o.key === chosenKey) ??
      playbookData.strategyOptions[0];
    if (opt) {
      setVoucherDraft({
        code: opt.voucherCode,
        discountValue: Math.min(30, Math.max(1, Math.round(opt.discountValue))),
        minOrderValue: Math.round(opt.minOrderValue),
        maxDiscountVnd: Math.round(opt.maxDiscountVnd ?? opt.minOrderValue * (opt.discountValue / 100)),
      });
    }

    // Seed Step 3 editable SEO drafts
    const nextSeo: Record<string, EditableSeoDraft> = {};
    for (const tp of playbookData.targetProducts) {
      nextSeo[tp.productId] = {
        title: tp.proposedSeoTitle,
        descPatch: tp.proposedDescriptionPatch,
        keywordsUsed: [],
        touchesHardSpecs: false,
        hardSpecWarning: null,
      };
    }
    setSeoDrafts(nextSeo);
    setSeoSpecConfirmed({});
    setSeoResearchResult(null);

    // Seed Step 4 quick 5-tier texts
    setStageDraft({
      ribbonText: playbookData.seasonalShowcase.ribbonText || '',
      campaignTitle: playbookData.seasonalShowcase.campaignTitle || '',
      campaignSubtitle: playbookData.seasonalShowcase.campaignSubtitle || '',
      dealGridHeadline: playbookData.seasonalShowcase.dealGridHeadline || '',
    });
  }, [playbookData]);

  // Keep Step 2 voucher draft in sync when user toggles Option A <-> Option B
  function handleSelectStrategyOption(optKey: 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY') {
    setSelectedOptKey(optKey);
    const opt = playbookData?.strategyOptions.find((o) => o.key === optKey);
    if (opt) {
      setVoucherDraft({
        code: opt.voucherCode,
        discountValue: Math.min(30, Math.max(1, Math.round(opt.discountValue))),
        minOrderValue: Math.round(opt.minOrderValue),
        maxDiscountVnd: Math.round(opt.maxDiscountVnd ?? opt.minOrderValue * (opt.discountValue / 100)),
      });
    }
  }

  // Ensure every product ticked in Step 1 has an editable SEO draft ready
  function ensureSeoDraftForProduct(prod: SellerProductDto) {
    setSeoDrafts((prev) => {
      if (prev[prod.id]) return prev;
      const seasonTag =
        playbookData?.seasonalShowcase.navTabLabel ||
        SEASON_PILLS.find((s) => s.key === selectedSeason)?.label ||
        'Ưu Đãi';
      const cleanName = stripOldSeasonPrefix(prod.name);
      return {
        ...prev,
        [prod.id]: {
          title: `[${seasonTag}] ${cleanName}`.slice(0, 118),
          descPatch: `[${seasonTag}] Áp dụng mã ưu đãi ${voucherDraft.code} cho các phân loại đủ hàng. Tư vấn chọn size/phân loại chi tiết và đổi trả minh bạch theo chính sách shop.`,
          keywordsUsed: [],
          touchesHardSpecs: false,
          hardSpecWarning: null,
        },
      };
    });
  }

  function handleToggleProductInPlaybook(prod: SellerProductDto) {
    setCustomProductRoles((prev) => {
      const next = { ...prev };
      if (next[prod.id]) {
        delete next[prod.id];
      } else {
        next[prod.id] = 'MAIN_OVERSTOCK';
        ensureSeoDraftForProduct(prod);
      }
      return next;
    });
    if (frozenProductIds.has(prod.id)) {
      setConfirmCampaignSpecs(false);
    }
  }

  // Auto-load tab data on demand when switching to an empty tab
  useEffect(() => {
    if (!shop?.id) return;
    setErrorMsg(null);
    if (activeTab === 'PLAYBOOK') {
      if (!playbookData) void loadPlaybook(selectedSeason);
      if (!inventoryData) {
        void fetchSellerInventoryOptimize({ shopId: shop.id, days: 30 })
          .then(onInventoryChange)
          .catch(() => {});
      }
    } else if (activeTab === 'INVENTORY' && !inventoryData) {
      void loadInventory(null);
    } else if (activeTab === 'DOCTOR' && !doctorData) {
      void loadDoctor();
    } else if (activeTab === 'RADAR' && !radarData) {
      void loadRadar();
    }
  }, [activeTab, shop?.id]);

  async function loadInventory(budget: number | null) {
    if (!shop?.id) return;
    setLoadingTab('INVENTORY');
    setErrorMsg(null);
    try {
      const res = await fetchSellerInventoryOptimize({
        shopId: shop.id,
        days: 30,
        budgetVnd: budget,
      });
      onInventoryChange(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được dữ liệu Tồn kho AI.');
    } finally {
      setLoadingTab(null);
    }
  }

  async function loadPlaybook(
    season: SeasonKey,
    opts?: { productIds?: string[]; allowQualityOverride?: boolean; triggerAutoSeo?: boolean },
  ) {
    if (!shop?.id) return;
    if (opts?.productIds) {
      setRecalculatingAi(true);
    } else {
      setLoadingTab('PLAYBOOK');
    }
    setErrorMsg(null);
    try {
      const res = await generateSellerPlaybook({
        shopId: shop.id,
        seasonKey: season,
        customSeasonLabel: season === 'CUSTOM' ? customSeasonTitle : null,
        productIds: opts?.productIds,
        allowQualityOverride: opts?.allowQualityOverride ?? false,
        enableWebSearch: false,
      });
      onPlaybookChange(res);
      if (opts?.triggerAutoSeo || autoResearchSeo) {
        const pids = (opts?.productIds?.length ? opts.productIds : res.targetProducts.map((t) => t.productId));
        if (pids.length > 0) {
          void handleResearchPlaybookSeo(
            pids,
            res.seasonKey,
            res.strategyOptions[0]?.voucherCode || voucherDraft.code,
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tạo được kế hoạch chiến dịch lúc này.');
    } finally {
      setLoadingTab(null);
      setRecalculatingAi(false);
    }
  }

  async function handleResearchPlaybookSeo(
    overridePids?: string[],
    overrideSeason?: SeasonKey,
    overrideVoucherCode?: string,
  ) {
    if (!shop?.id) return;
    const pids = overridePids ?? selectedProductIds;
    if (pids.length === 0) {
      setErrorMsg('Hãy chọn ít nhất 1 sản phẩm ở Bước 1 trước khi tra Google Search SEO.');
      return;
    }
    setResearchingSeo(true);
    setErrorMsg(null);
    try {
      const res = await researchSellerPlaybookSeo({
        shopId: shop.id,
        seasonKey: overrideSeason ?? selectedSeason,
        productIds: pids,
        voucherCode: overrideVoucherCode ?? voucherDraft.code,
        customSeasonLabel: (overrideSeason ?? selectedSeason) === 'CUSTOM' ? customSeasonTitle : null,
        enableWebSearch: true,
      });
      setSeoResearchResult(res);
      setSeoDrafts((prev) => {
        const next = { ...prev };
        for (const d of res.drafts) {
          next[d.productId] = {
            title: d.proposedSeoTitle,
            descPatch: d.proposedDescriptionPatch,
            keywordsUsed: d.keywordsUsed,
            touchesHardSpecs: d.touchesHardSpecs,
            hardSpecWarning: d.hardSpecWarning ?? null,
          };
        }
        return next;
      });
      setExpandedSteps((prev) => ({ ...prev, STEP_3_BATCH_SEO: true }));
      onFeedback(
        res.usedGoogleSearch
          ? `Google Search → AI đã tra ${res.trendingKeywords.length} từ khóa (${res.webSources.length} nguồn web) và viết lại SEO cho ${res.drafts.length} sản phẩm!`
          : `Đã sinh bản nháp SEO theo từ khóa mùa lễ cho ${res.drafts.length} sản phẩm!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tra cứu được SEO từ Google Search.');
    } finally {
      setResearchingSeo(false);
    }
  }

  async function loadDoctor() {
    if (!shop?.id) return;
    setLoadingTab('DOCTOR');
    setErrorMsg(null);
    try {
      const res = await fetchSellerListingDoctor({
        shopId: shop.id,
        enableVisionAudit: false,
        enableWebSearch: false,
      });
      onDoctorChange(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được Bác sĩ Sản phẩm.');
    } finally {
      setLoadingTab(null);
    }
  }

  async function loadRadar() {
    if (!shop?.id) return;
    setLoadingTab('RADAR');
    setErrorMsg(null);
    try {
      const res = await fetchSellerCompetitiveRadar({ shopId: shop.id });
      onRadarChange(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được Radar đối chuẩn ngành.');
    } finally {
      setLoadingTab(null);
    }
  }

  // Live client-side recalculation whenever Seller customizes Step 1 products or Step 2 Voucher (<1ms)
  const liveEconomics = useMemo(() => {
    if (!playbookData) return null;
    const baseOpt =
      playbookData.strategyOptions.find((o) => o.key === selectedOptKey) ??
      playbookData.strategyOptions[0];
    if (!baseOpt) return null;

    const basePids = new Set(playbookData.targetProducts.map((t) => t.productId));
    const isBasketEdited =
      selectedProductIds.length !== basePids.size ||
      selectedProductIds.some((id) => !basePids.has(id));
    const isVoucherEdited =
      voucherDraft.code.trim().toUpperCase() !== baseOpt.voucherCode.trim().toUpperCase() ||
      Math.round(voucherDraft.discountValue) !== Math.round(baseOpt.discountValue) ||
      Math.round(voucherDraft.minOrderValue) !== Math.round(baseOpt.minOrderValue);

    const stockOf = (ids: string[]) =>
      ids.reduce((acc, id) => {
        const prod = products.find((p) => p.id === id);
        if (!prod) return acc;
        return acc + prod.variants.reduce((s, v) => s + Math.max(0, v.stock), 0);
      }, 0);

    const baseStock = Math.max(1, stockOf([...basePids]));
    const curStock = Math.max(1, stockOf(selectedProductIds));
    const stockScale = Math.min(2.4, Math.max(0.35, curStock / baseStock));

    const disc = Math.min(30, Math.max(1, voucherDraft.discountValue));
    const baseDisc = Math.max(1, baseOpt.discountValue);
    const estGrossMargin = 0.46;
    const discRatio = disc / 100;
    const breakEvenLift = Math.round(
      ((discRatio / Math.max(0.08, estGrossMargin - discRatio)) * 100) * 10,
    ) / 10;

    // Elasticity adjustment relative to AI baseline option
    const liftFactor = (1 + (disc / 100) * 1.6) / (1 + (baseDisc / 100) * 1.6);
    const marginFactor = Math.max(0.25, (estGrossMargin - discRatio) / Math.max(0.1, estGrossMargin - baseDisc / 100));
    const p50 = isBasketEdited || isVoucherEdited
      ? Math.round(baseOpt.projectedNetProfitP50Vnd * stockScale * liftFactor * marginFactor)
      : Math.round(baseOpt.projectedNetProfitP50Vnd);
    const cash = isBasketEdited || isVoucherEdited
      ? Math.round(baseOpt.projectedCashRecoveredVnd * stockScale * liftFactor * ((1 - discRatio) / (1 - baseDisc / 100)))
      : Math.round(baseOpt.projectedCashRecoveredVnd);

    return {
      isCustomized: isBasketEdited || isVoucherEdited,
      breakEvenLiftPercent: isVoucherEdited ? breakEvenLift : baseOpt.breakEvenLiftPercent,
      projectedNetProfitP50Vnd: p50,
      projectedCashRecoveredVnd: cash,
      mainCount: selectedProductIds.filter((id) => customProductRoles[id] === 'MAIN_OVERSTOCK').length,
      boosterCount: selectedProductIds.filter((id) => customProductRoles[id] === 'AOV_BOOSTER').length,
    };
  }, [playbookData, selectedOptKey, selectedProductIds, customProductRoles, voucherDraft, products]);

  // Live Pre-Flight checks updated immediately as seller edits products/voucher/SEO
  const livePreFlightChecks = useMemo(() => {
    if (!playbookData) return [];
    const activeVouchers = (shop?.vouchers ?? []).filter(
      (v) => v.isActive !== false && v.code.toUpperCase() !== voucherDraft.code.trim().toUpperCase(),
    );
    let maxExistingPct = 0;
    const conflictCodes: string[] = [];
    for (const v of activeVouchers) {
      const pct =
        v.discountType === 'PERCENT'
          ? v.discountValue
          : Math.round((v.discountValue / Math.max(100000, v.minOrderValue || 300000)) * 100);
      if (pct > maxExistingPct) maxExistingPct = pct;
      if (pct + voucherDraft.discountValue > 30) {
        conflictCodes.push(v.code);
      }
    }

    const voucherCheck =
      conflictCodes.length > 0
        ? {
            code: 'VOUCHER_STACKING_RISK',
            severity: 'WARNING' as const,
            title: 'Cảnh báo chồng mã Voucher vượt trần 30%',
            detail: `Mã đang bật (${conflictCodes.slice(0, 3).join(', ')}) nếu cộng dồn với ${voucherDraft.code} (-${voucherDraft.discountValue}%) sẽ đạt ~${Math.round(maxExistingPct + voucherDraft.discountValue)}%. Nên tạm tắt mã cũ khi phát hành.`,
          }
        : {
            code: 'VOUCHER_STACKING_RISK',
            severity: 'PASS' as const,
            title: 'Không xung đột chồng mã Voucher',
            detail: `Mức giảm -${voucherDraft.discountValue}% (${voucherDraft.code}) nằm trong trần an toàn <= 30% (hiện có ${activeVouchers.length} mã khác đang bật).`,
          };

    const qualityCheck =
      overriddenFrozenIds.length > 0
        ? {
            code: 'QUALITY_BRAKE_BLOCKED',
            severity: 'BLOCKED' as const,
            title: `Đang mở khóa ${overriddenFrozenIds.length} SP thuộc ô Đóng băng chất lượng`,
            detail: `Bỏ ${overriddenFrozenIds.length} sản phẩm đang bị khóa chất lượng khỏi chiến dịch.`,
          }
        : playbookData.preFlightChecks.find((c) => c.code === 'QUALITY_BRAKE_BLOCKED') ?? {
            code: 'QUALITY_BRAKE_BLOCKED',
            severity: 'PASS' as const,
            title: '100% rổ chiến dịch đạt Khiên Xanh',
            detail: 'Không có sản phẩm Đóng băng chất lượng nào trong rổ chiến dịch.',
          };

    let lowSkuCount = 0;
    for (const pid of selectedProductIds) {
      const prod = products.find((p) => p.id === pid);
      if (!prod) continue;
      for (const v of prod.variants) {
        if (v.stock <= 5) lowSkuCount += 1;
      }
    }
    const stockCheck =
      selectedProductIds.length === 0
        ? {
            code: 'STOCKOUT_SHIELDED',
            severity: 'BLOCKED' as const,
            title: 'Chưa chọn sản phẩm nào trong Bước 1',
            detail: 'Hãy chọn ít nhất 1 sản phẩm ở Bước 1 trước khi phát hành chiến dịch.',
          }
        : lowSkuCount > 0
          ? {
              code: 'STOCKOUT_SHIELDED',
              severity: 'WARNING' as const,
              title: `Đang bảo vệ ${lowSkuCount} biến thể tồn thấp (<= 5 chiếc)`,
              detail: `Rổ hiện có ${selectedProductIds.length} sản phẩm. Các biến thể <= 5 chiếc sẽ tự gắn cảnh báo tránh cháy size.`,
            }
          : {
              code: 'STOCKOUT_SHIELDED',
              severity: 'PASS' as const,
              title: `Tồn kho khỏe trên cả ${selectedProductIds.length} sản phẩm đã chọn`,
              detail: 'Toàn bộ biến thể trong rổ chiến dịch đều đủ tồn (> 5 chiếc).',
            };

    const flaggedSeo = selectedProductIds.filter((pid) => seoDrafts[pid]?.touchesHardSpecs);
    const legalCheck =
      flaggedSeo.length > 0
        ? {
            code: 'LEGAL_AND_SPEC_GUARD',
            severity: 'WARNING' as const,
            title: `Cờ Đỏ Thông Số Cứng ở ${flaggedSeo.length} bản nháp SEO`,
            detail:
              seoDrafts[flaggedSeo[0]]?.hardSpecWarning ||
              'Bản nháp SEO có thay đổi thông số gốc (ml/gsm/SPF). Vui lòng kiểm tra và tick xác nhận trong Bước 3.',
          }
        : {
            code: 'LEGAL_AND_SPEC_GUARD',
            severity: 'PASS' as const,
            title: 'Rà soát Pháp lý & Thông số cứng',
            detail: seoResearchResult?.usedGoogleSearch
              ? `Toàn bộ ${selectedProductIds.length} bản nháp SEO (tra Google Search → Gemini) đã vượt chốt chặn chống bịa thông số & cam kết y tế.`
              : 'Toàn bộ tiêu đề SEO & khẩu hiệu Kệ đã vượt qua chốt chặn chống bịa công dụng/thông số cứng.',
          };

    return [voucherCheck, qualityCheck, stockCheck, legalCheck];
  }, [
    playbookData,
    shop?.vouchers,
    voucherDraft,
    overriddenFrozenIds,
    selectedProductIds,
    products,
    seoDrafts,
    seoResearchResult,
  ]);

  const [pausedVoucherCodes, setPausedVoucherCodes] = useState<string[]>([]);
  const matchingVouchers = (shop?.vouchers ?? []).filter((voucher) => {
    const expiresAt = voucher.expiresAt?.length === 10 ? voucher.expiresAt + 'T23:59:59+07:00' : voucher.expiresAt;
    return voucher.isActive && (!expiresAt || Date.parse(expiresAt) >= Date.now())
      && voucher.discountType === 'PERCENT' && voucher.minOrderValue === voucherDraft.minOrderValue
      && voucher.code.toUpperCase() !== voucherDraft.code.trim().toUpperCase();
  });

  async function handleApplyPlaybook() {
    if (!shop || !playbookData || applyingPlaybook) return;
    const selection = selectedProductIds;
    if (!selection.length || selection.length > 6 || overriddenFrozenIds.length) {
      setExpandedSteps((prev) => ({ ...prev, STEP_1_CURATE_SKUS: true }));
      setErrorMsg('Chọn từ 1 đến 6 sản phẩm đủ điều kiện và bỏ sản phẩm đang bị khóa chất lượng.');
      return;
    }
    const applyVoucher = stepEnabled.STEP_2_VOUCHER_AOV !== false;
    const applySeo = stepEnabled.STEP_3_BATCH_SEO !== false;
    const applyShowcase = stepEnabled.STEP_4_SEASONAL_STAGE !== false;
    if (!applyVoucher && !applySeo && !applyShowcase) {
      setErrorMsg('Bật ít nhất một bước áp dụng.');
      return;
    }
    if (!confirmCampaignSpecs || (applySeo && selection.some((id) => seoDrafts[id]?.touchesHardSpecs && !seoSpecConfirmed[id]))) {
      setErrorMsg('Hãy xác nhận các thông số của bản vá trước khi áp dụng.');
      return;
    }

    setApplyingPlaybook(true);
    setErrorMsg(null);
    try {
      const customSeasonLabel = playbookData.seasonKey === 'CUSTOM' ? customSeasonTitle.trim() : undefined;
      const key = JSON.stringify([shop.id, playbookData.id, selection, customSeasonLabel]);
      let pending = pendingCampaign.current?.key === key ? pendingCampaign.current.proposal : null;
      if (!pending) {
        pending = await createSellerCampaign(token, {
          shopId: shop.id, seasonKey: playbookData.seasonKey, customSeasonLabel,
          productIds: selection, enableWebSearch: false,
        });
        pendingCampaign.current = { key, proposal: pending };
      }
      const approved = await approveSellerActionProposal(token, pending.id, {
        enabledStepKeys: [
          'STEP_1_BASKET',
          ...(applySeo ? ['STEP_2_SEO'] : []),
          ...(applyVoucher ? ['STEP_3_VOUCHER_STOPLOSS'] : []),
          ...(applyShowcase ? ['STEP_4_SHOWCASE'] : []),
        ],
        selectedProductIds: selection,
        selectedOptionKey: selectedOptKey,
        productRoles: Object.fromEntries(selection.map((id) => [id, customProductRoles[id]])),
        specMutationConfirmed: confirmCampaignSpecs,
        ...(applyVoucher ? {
          voucherCode: voucherDraft.code.trim().toUpperCase(),
          overrideDiscountValue: voucherDraft.discountValue,
          overrideMinOrderValue: voucherDraft.minOrderValue,
          maxDiscountVnd: voucherDraft.maxDiscountVnd,
          pauseConflictingVoucherCodes: matchingVouchers.filter((voucher) => pausedVoucherCodes.includes(voucher.code)).map((voucher) => voucher.code),
          stopLossRule: {
            minRemainingStockThreshold: stockFloor,
            maxTotalDiscountBudgetVnd: discountBudget,
          },
        } : {}),
        ...(applySeo ? {
          listingEdits: selection.flatMap((id) => {
            const product = products.find((item) => item.id === id);
            const draft = seoDrafts[id];
            if (!product || !draft) return [];
            return [{
              productId: id,
              title: (draft.title.trim() || product.name).slice(0, 120),
              description: mergeCampaignDescription(product.description, draft.descPatch),
            }];
          }),
        } : {}),
        ...(applyShowcase ? {
          showcaseCopy: Object.fromEntries(Object.entries(stageDraft)
            .filter(([, value]) => value.trim()).map(([field, value]) => [field, value.trim()])),
        } : {}),
      });
      setSavedCampaign(approved);
      setConfirmCampaignSpecs(false);
      await onRefreshWorkspace();
      onFeedback('Đã áp dụng chiến dịch ' + approved.title + '.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Áp dụng kế hoạch chiến dịch thất bại.');
    } finally {
      setApplyingPlaybook(false);
    }
  }

  async function handleRollbackPlaybook() {
    if (!savedCampaign || applyingPlaybook) return;
    setApplyingPlaybook(true);
    setErrorMsg(null);
    try {
      const reverted = await rollbackSellerActionProposal(token, savedCampaign.id);
      setSavedCampaign(null);
      pendingCampaign.current = null;
      await onRefreshWorkspace();
      onFeedback('Đã hoàn tác chiến dịch ' + reverted.title + '.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hoàn tác chiến dịch thất bại.');
    } finally {
      setApplyingPlaybook(false);
    }
  }

  async function handleApplyModularFix(productId: string, fix: ModularListingFixDto) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      onFeedback('Không tìm thấy sản phẩm trong danh sách quản trị.');
      return;
    }
    const key = `${productId}:${fix.fixKey}`;
    if (fix.touchesHardSpecs && !specConfirmedMap[key]) {
      setErrorMsg('Cờ Đỏ Thông Số Cứng: Vui lòng tick xác nhận đã kiểm tra thông số thật trước khi lưu.');
      return;
    }
    setBusyFixKey(key);
    setErrorMsg(null);
    try {
      const nextName = fix.fixKey === 'TITLE_SEO' ? fix.afterText : prod.name;
      const nextDesc =
        fix.fixKey === 'LEGAL_CLAIM_CLEANUP' || fix.fixKey === 'VARIANT_SIZE_GUIDE'
          ? fix.afterText
          : fix.fixKey === 'VERIFIED_FAQ'
            ? `${prod.description}\n\n[Hỏi–Đáp Xác Thực]\n${fix.afterText}`.slice(0, 4800)
            : prod.description;

      await updateSellerProduct(token, prod.id, {
        category: prod.category,
        targetGender: prod.targetGender,
        subCategory: prod.subCategory ?? undefined,
        categoryPath: prod.categoryPath,
        name: nextName,
        description: nextDesc,
        images: prod.images,
        weightGrams: prod.weightGrams,
        packageDimensions: prod.packageDimensions ?? undefined,
        status: prod.status,
        version: prod.version,
        variants: prod.variants,
      });
      setAppliedFixes((prev) => ({ ...prev, [key]: true }));
      await onRefreshWorkspace();
      onFeedback(`Đã áp dụng "${fix.title}" (+${fix.scoreDelta}đ) cho "${prod.name}"!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật sản phẩm.');
    } finally {
      setBusyFixKey(null);
    }
  }

  async function handlePublishPriorityReply(reviewId: string, draftText: string) {
    setBusyFixKey(`rev:${reviewId}`);
    setErrorMsg(null);
    try {
      await publishSellerReviewReply(token, reviewId, draftText);
      setRepliedReviews((prev) => ({ ...prev, [reviewId]: true }));
      onFeedback('Đã đăng phản hồi CSKH công khai cho đánh giá ưu tiên!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đăng phản hồi.');
    } finally {
      setBusyFixKey(null);
    }
  }

  const productThumbMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      if (p.images?.[0]) map.set(p.id, p.images[0]);
    }
    return map;
  }, [products]);

  const activeDoctorDiag = useMemo(() => {
    if (!doctorData || doctorData.diagnoses.length === 0) return null;
    return (
      doctorData.diagnoses.find((d) => d.productId === selectedDoctorProdId) ??
      doctorData.diagnoses[0]
    );
  }, [doctorData, selectedDoctorProdId]);

  const radarBreakdown = useMemo(() => {
    if (!radarData) return { strengths: [], weaknesses: [] };
    const withDelta = radarData.axes.filter(
      (ax) => ax.deltaPercent !== null && ax.deltaPercent !== undefined,
    );
    const strengths = [...withDelta]
      .filter((ax) => (ax.deltaPercent ?? 0) >= 0)
      .sort((a, b) => (b.deltaPercent ?? 0) - (a.deltaPercent ?? 0))
      .slice(0, 3);
    const weaknesses = [...withDelta]
      .filter((ax) => (ax.deltaPercent ?? 0) < 0)
      .sort((a, b) => (a.deltaPercent ?? 0) - (b.deltaPercent ?? 0))
      .slice(0, 3);
    return { strengths, weaknesses };
  }, [radarData]);

  function handleRefreshCurrentTool() {
    if (activeTab === 'PLAYBOOK') void loadPlaybook(selectedSeason);
    else if (activeTab === 'INVENTORY') {
      const val = Number(budgetInput);
      void loadInventory(Number.isFinite(val) && val > 0 ? val : null);
    } else if (activeTab === 'DOCTOR') void loadDoctor();
    else void loadRadar();
  }

  function friendlySeverityLabel(sev: 'PASS' | 'WARNING' | 'BLOCKED'): string {
    if (techMode) return sev;
    if (sev === 'PASS') return 'An toàn';
    if (sev === 'WARNING') return 'Lưu ý';
    return 'Cần xác nhận';
  }

  const selectedSeasonLabel =
    selectedSeason === 'CUSTOM'
      ? customSeasonTitle.trim() || 'Chiến dịch riêng'
      : SEASON_PILLS.find((s) => s.key === selectedSeason)?.label ?? 'Chiến dịch';

  const selectedProductsList = useMemo(
    () => activeShopProducts.filter((p) => Boolean(customProductRoles[p.id])),
    [activeShopProducts, customProductRoles],
  );

  const activeStrategyOpt = useMemo(
    () =>
      playbookData?.strategyOptions.find((o) => o.key === selectedOptKey) ??
      playbookData?.strategyOptions[0] ??
      null,
    [playbookData, selectedOptKey],
  );

  const summaryEconomics = useMemo(() => {
    const showLive = Boolean(liveEconomics?.isCustomized);
    const discountPct = showLive
      ? voucherDraft.discountValue
      : activeStrategyOpt?.discountValue ?? voucherDraft.discountValue;
    const minOrder = showLive
      ? voucherDraft.minOrderValue
      : activeStrategyOpt?.minOrderValue ?? voucherDraft.minOrderValue;
    const profitVnd = showLive
      ? liveEconomics?.projectedNetProfitP50Vnd ?? 0
      : activeStrategyOpt?.projectedNetProfitP50Vnd ?? 0;
    const cashVnd = showLive
      ? liveEconomics?.projectedCashRecoveredVnd ?? 0
      : activeStrategyOpt?.projectedCashRecoveredVnd ?? 0;
    const breakEvenPct = showLive
      ? liveEconomics?.breakEvenLiftPercent ?? 0
      : activeStrategyOpt?.breakEvenLiftPercent ?? 0;
    return { discountPct, minOrder, profitVnd, cashVnd, breakEvenPct };
  }, [activeStrategyOpt, liveEconomics, voucherDraft.discountValue, voucherDraft.minOrderValue]);

  const blockedCheckCount = livePreFlightChecks.filter((c) => c.severity === 'BLOCKED').length;
  const warningCheckCount = livePreFlightChecks.filter((c) => c.severity === 'WARNING').length;
  const voucherEnabled = stepEnabled.STEP_2_VOUCHER_AOV !== false;
  const seoEnabled = stepEnabled.STEP_3_BATCH_SEO !== false;
  const stageEnabled = stepEnabled.STEP_4_SEASONAL_STAGE !== false;

  const canAdvanceFromStep2 = selectedProductIds.length > 0 && overriddenFrozenIds.length === 0;
  const enabledExtrasLabels = [
    seoEnabled ? 'Google SEO' : null,
    stageEnabled ? 'Kệ trang Shop' : null,
  ].filter(Boolean) as string[];

  return (
    <div className="ax-ai-page-root">
      {/* Clean Unified Page Action Bar (no duplicate AI buttons on Playbook) */}
      <div className="ax-ai-toolbar">
        <div className="ax-ai-toolbar-info">
          <strong>{shop?.name || 'Gian hàng của bạn'}</strong>
          <span aria-hidden="true">·</span>
          <span>{activeShopProducts.length} sản phẩm đang bán</span>
          {activeTab === 'INVENTORY' && inventoryData && (
            <>
              <span aria-hidden="true">·</span>
              <span>{inventoryData.items.length} phân loại (Màu × Size)</span>
            </>
          )}
          {techMode && (
            <span className="scw-tech-active-tag">
              Chế độ bảo vệ đồ án
            </span>
          )}
        </div>

        <div className="ax-ai-toolbar-actions">
          {onToggleTechMode && (
            <button
              type="button"
              className={`scw-tech-icon-btn ${techMode ? 'is-on' : ''}`}
              onClick={onToggleTechMode}
              aria-pressed={techMode}
              aria-label={techMode ? 'Tắt chế độ kỹ thuật bảo vệ đồ án' : 'Bật chế độ kỹ thuật bảo vệ đồ án'}
              title="Bật/tắt thông số thuật toán học thuật (Knapsack, P10–P90, Break-Even, Evidence X-Ray) khi bảo vệ đồ án"
            >
              <GraduationCap size={16} weight={techMode ? 'fill' : 'regular'} aria-hidden="true" />
              {techMode && <span>Bảo vệ</span>}
            </button>
          )}
          <button
            type="button"
            className="ax-s5-btn-ghost"
            onClick={handleRefreshCurrentTool}
            disabled={loadingTab === activeTab}
          >
            <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="ax-s5-banner-err" role="alert" style={{ margin: 0 }}>
          <WarningCircle size={16} weight="fill" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loadingTab === activeTab ? (
        <div className="scw-card">
          <div className="ax-s5-loading">
            <Sparkle size={18} weight="fill" aria-hidden="true" />
            <span>
              {activeTab === 'PLAYBOOK'
                ? 'AI đang phân tích dữ liệu thật của gian hàng để gợi ý chiến dịch...'
                : activeTab === 'INVENTORY'
                  ? 'AI đang kiểm tra tồn kho và tính gợi ý nhập hàng cho gian hàng...'
                  : activeTab === 'DOCTOR'
                    ? 'AI đang chấm điểm 4 trụ bài đăng và rà soát đánh giá ưu tiên...'
                    : 'AI đang tổng hợp biểu đồ so sánh ẩn danh với các gian hàng cùng ngành...'}
            </span>
          </div>
        </div>
      ) : (
        <>
          {/* ===================== TRANG 1: WIZARD 3 BƯỚC TẠO CHIẾN DỊCH ===================== */}
          {activeTab === 'PLAYBOOK' && savedCampaign && (
            <div className="scw-live-banner" role="status">
              <div className="scw-live-banner-info">
                <CheckCircle size={20} weight="fill" aria-hidden="true" />
                <div>
                  <strong>Chiến dịch đang chạy: {savedCampaign.title}</strong>
                  <span>Đã áp dụng lên gian hàng — bạn có thể xem trực tiếp hoặc hoàn tác về bản cũ bất cứ lúc nào.</span>
                </div>
              </div>
              <div className="scw-live-banner-actions">
                {shop?.id && (
                  <a
                    href={buildShopPath(shop)}
                    target="_blank"
                    rel="noreferrer"
                    className="scw-btn-secondary"
                  >
                    <span>Mở trang Shop</span>
                    <ArrowSquareOut size={14} weight="bold" aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  className="ax-s5-btn-danger"
                  disabled={applyingPlaybook}
                  onClick={() => void handleRollbackPlaybook()}
                >
                  <ArrowCounterClockwise size={14} weight="bold" aria-hidden="true" />
                  <span>Hoàn tác chiến dịch</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'PLAYBOOK' && (
            <div className="scw-root">
              {/* 3-Step Horizontal Progress Stepper */}
              <nav className="scw-stepper" aria-label="Các bước tạo chiến dịch">
                {[
                  {
                    step: 1 as const,
                    title: 'Dịp & Mức ưu đãi',
                    meta: `${selectedSeasonLabel} · -${summaryEconomics.discountPct}%`,
                  },
                  {
                    step: 2 as const,
                    title: 'Sản phẩm & Mã giảm',
                    meta: `${selectedProductIds.length} SP${voucherEnabled ? ` · ${voucherDraft.code}` : ''}`,
                  },
                  {
                    step: 3 as const,
                    title: 'Kiểm tra & Phát hành',
                    meta:
                      blockedCheckCount > 0
                        ? `${blockedCheckCount} mục cần xử lý`
                        : warningCheckCount > 0
                          ? `${warningCheckCount} lưu ý nhẹ`
                          : 'An toàn · Sẵn sàng',
                  },
                ].map((item) => {
                  const isCurrent = wizardStep === item.step;
                  const isDone = wizardStep > item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      className={`scw-step-tab ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      onClick={() => setWizardStep(item.step)}
                    >
                      <span className="scw-step-num" aria-hidden="true">
                        {isDone ? <Check size={14} weight="bold" /> : item.step}
                      </span>
                      <span className="scw-step-copy">
                        <strong>Bước {item.step} · {item.title}</strong>
                        <small>{item.meta}</small>
                      </span>
                    </button>
                  );
                })}
              </nav>

              <div className="scw-layout">
                {/* LEFT COLUMN: Active Step Workspace */}
                <div className="scw-main-col">
                  {/* ---------- BƯỚC 1: DỊP LỄ & GÓI ƯU ĐÃI ---------- */}
                  {wizardStep === 1 && (
                    <section className="scw-card" aria-labelledby="scw-step1-heading">
                      <div className="scw-section-block">
                        <div className="scw-block-head">
                          <div>
                            <h2 id="scw-step1-heading" className="scw-title">
                              Chọn dịp khuyến mãi
                            </h2>
                            <p className="scw-desc">
                              Chọn dịp bán hàng phù hợp — AI sẽ tự gợi ý rổ sản phẩm và mức giảm có lời cho gian hàng.
                            </p>
                          </div>
                          {techMode && playbookData && (
                            <span className="scw-badge-neutral">
                              {playbookData.seasonalShowcase.brandHarmonyPalette.contrastRatioNote || 'WCAG AA'}
                            </span>
                          )}
                        </div>

                        <div className="scw-season-row" role="group" aria-label="Danh sách dịp khuyến mãi">
                          {SEASON_PILLS.map((sp) => (
                            <button
                              key={sp.key}
                              type="button"
                              className={`scw-season-pill ${selectedSeason === sp.key ? 'is-active' : ''}`}
                              aria-pressed={selectedSeason === sp.key}
                              onClick={() => {
                                setSelectedSeason(sp.key);
                                void loadPlaybook(sp.key);
                              }}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>

                        {selectedSeason === 'CUSTOM' && (
                          <div className="scw-custom-season-row">
                            <label className="scw-field" style={{ flex: 1 }}>
                              <span>Tên chiến dịch riêng của Shop</span>
                              <input
                                type="text"
                                className="scw-input"
                                value={customSeasonTitle}
                                onChange={(e) => setCustomSeasonTitle(e.target.value)}
                                placeholder="VD: Sinh nhật Shop 12.12, Xả kho cuối mùa..."
                              />
                            </label>
                            <button
                              type="button"
                              className="scw-btn-primary"
                              style={{ alignSelf: 'flex-end' }}
                              onClick={() => void loadPlaybook('CUSTOM')}
                            >
                              Tạo gợi ý AI
                            </button>
                          </div>
                        )}
                      </div>

                      {playbookData && (
                        <div className="scw-section-block scw-divider-top">
                          <div className="scw-block-head">
                            <div>
                              <h3 className="scw-subtitle">Chọn mục tiêu ưu đãi</h3>
                              <p className="scw-desc">
                                Chọn mức giảm giá phù hợp với mục tiêu đợt này của bạn. Bạn vẫn có thể sửa số cụ thể ở Bước 2.
                              </p>
                            </div>
                            {techMode && (
                              <span className="scw-badge-neutral">Unit Economics · D-052 (≤ 30%)</span>
                            )}
                          </div>

                          <div className="scw-strategy-grid">
                            {playbookData.strategyOptions.map((opt) => {
                              const active = selectedOptKey === opt.key;
                              const showLive = active && liveEconomics?.isCustomized;
                              const displayDisc = showLive ? voucherDraft.discountValue : opt.discountValue;
                              const displayMin = showLive ? voucherDraft.minOrderValue : opt.minOrderValue;
                              const displayBe = showLive
                                ? liveEconomics.breakEvenLiftPercent
                                : opt.breakEvenLiftPercent;
                              const displayP50 = showLive
                                ? liveEconomics.projectedNetProfitP50Vnd
                                : opt.projectedNetProfitP50Vnd;
                              const displayCash = showLive
                                ? liveEconomics.projectedCashRecoveredVnd
                                : opt.projectedCashRecoveredVnd;
                              const isMargin = opt.key === 'OPTION_A_MARGIN';

                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  className={`scw-strategy-card ${active ? 'is-selected' : ''}`}
                                  aria-pressed={active}
                                  onClick={() => handleSelectStrategyOption(opt.key)}
                                >
                                  <div className="scw-strategy-top">
                                    <span className="scw-strategy-name">
                                      {isMargin ? 'Giữ lãi tốt hơn' : 'Đẩy hàng nhanh thu tiền'}
                                    </span>
                                    {showLive ? (
                                      <span className="scw-badge-warn">Đang tùy chỉnh</span>
                                    ) : (
                                      opt.isRecommended && <span className="scw-badge-safe">Khuyên dùng</span>
                                    )}
                                  </div>

                                  <div className="scw-strategy-discount">
                                    <strong>Giảm {displayDisc}%</strong>
                                    <span>Đơn từ {formatVnd(displayMin)}</span>
                                  </div>

                                  <p className="scw-strategy-outcome">
                                    {isMargin ? (
                                      <>
                                        Ước tính lời <strong>{formatVnd(displayP50)}</strong> · Thu về khoảng {formatVnd(displayCash)}
                                      </>
                                    ) : (
                                      <>
                                        Thu tiền nhanh khoảng <strong>{formatVnd(displayCash)}</strong> · Lời ước tính {formatVnd(displayP50)}
                                      </>
                                    )}
                                  </p>

                                  {techMode && (
                                    <div className="scw-strategy-tech">
                                      <span>Hòa vốn: +{displayBe}% sản lượng</span>
                                      <span>
                                        Biên độ P10–P90: {Math.round(opt.projectedNetProfitP10Vnd / 1000)}K–
                                        {Math.round(opt.projectedNetProfitP90Vnd / 1000)}K
                                      </span>
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="scw-step-footer">
                        <span className="scw-footer-hint">Bước 1 / 3 · Thiết lập nhanh mất chưa tới 1 phút</span>
                        <button
                          type="button"
                          className="scw-btn-primary"
                          disabled={!playbookData}
                          onClick={() => setWizardStep(2)}
                        >
                          <span>Tiếp tục: Chọn sản phẩm &amp; Mã giảm</span>
                          <ArrowRight size={15} weight="bold" aria-hidden="true" />
                        </button>
                      </div>
                    </section>
                  )}

                  {/* ---------- BƯỚC 2: SẢN PHẨM, MÃ GIẢM & TÙY CHỌN NÂNG CAO ---------- */}
                  {wizardStep === 2 && playbookData && (
                    <section className="scw-card" aria-labelledby="scw-step2-heading">
                      {/* Core 1: Products */}
                      <div className="scw-section-block">
                        <div className="scw-block-head">
                          <div>
                            <h2 id="scw-step2-heading" className="scw-title">
                              Sản phẩm chạy sale ({selectedProductIds.length}/{activeShopProducts.length})
                            </h2>
                            <p className="scw-desc">
                              Chọn những sản phẩm bạn muốn đưa vào đợt ưu đãi này. Sản phẩm có cảnh báo chất lượng được tự động giữ lại.
                            </p>
                          </div>
                          <button
                            type="button"
                            className="scw-btn-secondary"
                            onClick={() => {
                              const allMap: Record<string, 'MAIN_OVERSTOCK' | 'AOV_BOOSTER'> = {};
                              const eligible = activeShopProducts.filter((p) => !frozenProductIds.has(p.id));
                              eligible.forEach((p, idx) => {
                                allMap[p.id] =
                                  idx === eligible.length - 1 && eligible.length >= 2
                                    ? 'AOV_BOOSTER'
                                    : 'MAIN_OVERSTOCK';
                                ensureSeoDraftForProduct(p);
                              });
                              setCustomProductRoles(allMap);
                              setConfirmCampaignSpecs(false);
                            }}
                          >
                            Chọn tất cả SP đạt chuẩn
                          </button>
                        </div>

                        <div className="scw-product-list">
                          {activeShopProducts.map((prod) => {
                            const isPicked = Boolean(customProductRoles[prod.id]);
                            const isFrozen = frozenProductIds.has(prod.id);
                            const totalStk = prod.variants.reduce((s, v) => s + v.stock, 0);
                            const minPrice = Math.min(
                              ...prod.variants.map((v) => v.sellingPrice || 0).filter((x) => x > 0),
                            );
                            return (
                              <div
                                key={prod.id}
                                className={`scw-product-row ${isPicked ? 'is-selected' : ''} ${isFrozen ? 'is-frozen' : ''}`}
                              >
                                <label className="scw-product-main">
                                  <input
                                    type="checkbox"
                                    checked={isPicked}
                                    disabled={isFrozen && !isPicked}
                                    onChange={() => handleToggleProductInPlaybook(prod)}
                                  />
                                  <div className="scw-product-thumb-wrap">
                                    {prod.images?.[0] ? (
                                      <img src={prod.images[0]} alt={prod.name} className="scw-product-thumb" />
                                    ) : (
                                      <Package size={18} aria-hidden="true" />
                                    )}
                                  </div>
                                  <div className="scw-product-info">
                                    <strong title={prod.name}>{prod.name}</strong>
                                    <div className="scw-product-meta">
                                      <span>Tồn: {totalStk}</span>
                                      {Number.isFinite(minPrice) && <span>· {formatVnd(minPrice)}</span>}
                                      {isFrozen ? (
                                        <span className="is-danger">
                                          · {techMode ? 'Khóa chất lượng (QUALITY_FREEZE)' : 'Tạm khóa (nhiều góp ý xấu)'}
                                        </span>
                                      ) : (
                                        <span className="is-safe">· Đánh giá tốt</span>
                                      )}
                                    </div>
                                  </div>
                                </label>
                                {isPicked && (
                                  <select
                                    aria-label={`Vai trò của ${prod.name}`}
                                    className="scw-select"
                                    value={customProductRoles[prod.id]}
                                    onChange={(e) =>
                                      setCustomProductRoles((prev) => ({
                                        ...prev,
                                        [prod.id]: e.target.value as 'MAIN_OVERSTOCK' | 'AOV_BOOSTER',
                                      }))
                                    }
                                  >
                                    <option value="MAIN_OVERSTOCK">SP chính</option>
                                    <option value="AOV_BOOSTER">Mua kèm đủ đơn</option>
                                  </select>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {selectedProductIds.length === 0 && (
                          <p className="scw-inline-error" role="alert">
                            Vui lòng chọn ít nhất 1 sản phẩm để tiếp tục.
                          </p>
                        )}
                        {overriddenFrozenIds.length > 0 && (
                          <p className="scw-inline-error" role="alert">
                            Vui lòng bỏ chọn sản phẩm đang tạm khóa chất lượng trước khi phát hành.
                          </p>
                        )}
                      </div>

                      {/* Core 2: Voucher */}
                      <div className="scw-section-block scw-divider-top">
                        <div className="scw-block-head">
                          <div>
                            <h3 className="scw-subtitle">Mã giảm giá áp dụng</h3>
                            <p className="scw-desc">
                              Tự động tạo mã giảm giá theo đúng gói ưu đãi bạn đã chọn.
                            </p>
                          </div>
                          <label className="scw-switch-label">
                            <input
                              type="checkbox"
                              checked={voucherEnabled}
                              onChange={(e) =>
                                setStepEnabled((prev) => ({ ...prev, STEP_2_VOUCHER_AOV: e.target.checked }))
                              }
                            />
                            <span>{voucherEnabled ? 'Đang bật mã' : 'Không tạo mã'}</span>
                          </label>
                        </div>

                        {voucherEnabled && (
                          <div className="scw-form-grid">
                            <label className="scw-field">
                              <span>Mã giảm giá</span>
                              <input
                                type="text"
                                className="scw-input scw-mono"
                                value={voucherDraft.code}
                                maxLength={24}
                                onChange={(e) =>
                                  setVoucherDraft((prev) => ({
                                    ...prev,
                                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                                  }))
                                }
                              />
                            </label>
                            <label className="scw-field">
                              <span>Mức giảm % (tối đa 30%)</span>
                              <input
                                type="number"
                                className="scw-input"
                                min={1}
                                max={30}
                                value={voucherDraft.discountValue}
                                onChange={(e) => {
                                  const val = Math.min(30, Math.max(1, Number(e.target.value) || 1));
                                  setVoucherDraft((prev) => ({ ...prev, discountValue: val }));
                                }}
                              />
                            </label>
                            <label className="scw-field">
                              <span>Áp dụng cho đơn từ (₫)</span>
                              <input
                                type="number"
                                className="scw-input"
                                min={0}
                                step={10000}
                                value={voucherDraft.minOrderValue}
                                onChange={(e) =>
                                  setVoucherDraft((prev) => ({
                                    ...prev,
                                    minOrderValue: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                              />
                            </label>
                            <label className="scw-field">
                              <span>Giảm tối đa mỗi đơn (₫)</span>
                              <input
                                type="number"
                                className="scw-input"
                                min={10000}
                                step={5000}
                                value={voucherDraft.maxDiscountVnd}
                                onChange={(e) =>
                                  setVoucherDraft((prev) => ({
                                    ...prev,
                                    maxDiscountVnd: Math.max(10000, Number(e.target.value) || 10000),
                                  }))
                                }
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Progressive Disclosure: Advanced AI Add-ons */}
                      <div className="scw-section-block scw-divider-top">
                        <div className="scw-block-head">
                          <div>
                            <h3 className="scw-subtitle">Tùy chọn nâng cao (AI hỗ trợ thêm)</h3>
                            <p className="scw-desc">
                              Bật/tắt nhanh hoặc mở chi tiết nếu bạn muốn chỉnh sâu SEO Google, chữ trên kệ Shop hoặc giới hạn ngân sách.
                            </p>
                          </div>
                        </div>

                        <div className="scw-adv-list">
                          {/* Advanced 1: Google SEO */}
                          <div className="scw-adv-item">
                            <div className="scw-adv-head">
                              <label className="scw-adv-toggle">
                                <input
                                  type="checkbox"
                                  checked={seoEnabled}
                                  onChange={(e) =>
                                    setStepEnabled((prev) => ({ ...prev, STEP_3_BATCH_SEO: e.target.checked }))
                                  }
                                />
                                <div>
                                  <strong>
                                    Tối ưu tiêu đề &amp; mô tả bằng Google SEO ({selectedProductIds.length} SP)
                                    {seoResearchResult?.usedGoogleSearch ? ' · Đã tra Google' : ''}
                                  </strong>
                                  <span>AI tra từ khóa tìm kiếm thật trên Google và viết lại tiêu đề/mô tả (có hoàn tác bản cũ).</span>
                                </div>
                              </label>
                              <button
                                type="button"
                                className="scw-expand-btn"
                                aria-expanded={Boolean(expandedSteps.STEP_3_BATCH_SEO)}
                                onClick={() =>
                                  setExpandedSteps((prev) => ({
                                    ...prev,
                                    STEP_3_BATCH_SEO: !prev.STEP_3_BATCH_SEO,
                                  }))
                                }
                              >
                                <span>{expandedSteps.STEP_3_BATCH_SEO ? 'Thu gọn' : 'Chỉnh SEO'}</span>
                                {expandedSteps.STEP_3_BATCH_SEO ? <CaretUp size={13} aria-hidden="true" /> : <CaretDown size={13} aria-hidden="true" />}
                              </button>
                            </div>

                            {expandedSteps.STEP_3_BATCH_SEO && (
                              <div className="scw-adv-body">
                                <div className="scw-seo-toolbar">
                                  <button
                                    type="button"
                                    className="scw-btn-primary"
                                    disabled={researchingSeo || selectedProductIds.length === 0}
                                    onClick={() => void handleResearchPlaybookSeo()}
                                  >
                                    <Globe size={15} weight="bold" aria-hidden="true" />
                                    <span>
                                      {researchingSeo
                                        ? 'Đang tra Google Search & viết SEO...'
                                        : `Tra Google Search & Viết SEO AI (${selectedProductIds.length} SP)`}
                                    </span>
                                  </button>
                                  <label className="scw-check-inline">
                                    <input
                                      type="checkbox"
                                      checked={autoResearchSeo}
                                      onChange={(e) => setAutoResearchSeo(e.target.checked)}
                                    />
                                    <span>Tự chạy khi đổi dịp</span>
                                  </label>
                                </div>

                                {seoResearchResult && (
                                  <div className="scw-seo-result">
                                    <div className="scw-chip-wrap">
                                      <span className="scw-badge-safe">
                                        {seoResearchResult.usedGoogleSearch ? 'Đã tra Google Search' : 'Từ khóa theo mùa'}
                                      </span>
                                      <span className="scw-badge-safe">
                                        {seoResearchResult.usedGeminiCopywriter ? 'AI đã viết lại SEO' : 'Mẫu SEO chuẩn'}
                                      </span>
                                      {techMode && <span className="scw-badge-neutral">{seoResearchResult.latencyMs}ms</span>}
                                    </div>

                                    {seoResearchResult.trendingKeywords.length > 0 && (
                                      <div className="scw-seo-subblock">
                                        <span className="scw-small-label">Từ khóa khách đang tìm nhiều trên Google</span>
                                        <div className="scw-chip-wrap">
                                          {seoResearchResult.trendingKeywords.map((kw) => (
                                            <span key={kw} className="scw-kw-chip">#{kw}</span>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {seoResearchResult.webSources.length > 0 && (
                                      <div className="scw-seo-subblock">
                                        <span className="scw-small-label">Nguồn tham khảo từ Google</span>
                                        <div className="scw-chip-wrap">
                                          {seoResearchResult.webSources.map((src, i) => (
                                            <a
                                              key={`${src.url}-${i}`}
                                              href={src.url}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="scw-source-link"
                                            >
                                              <span>{src.title}</span>
                                              <ArrowSquareOut size={12} aria-hidden="true" />
                                            </a>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="scw-seo-draft-list">
                                  {selectedProductIds.map((pid) => {
                                    const prod = products.find((p) => p.id === pid);
                                    if (!prod) return null;
                                    const draft = seoDrafts[pid] ?? {
                                      title: `[${playbookData.seasonalShowcase.navTabLabel || selectedSeason}] ${stripOldSeasonPrefix(prod.name)}`,
                                      descPatch: '',
                                      keywordsUsed: [],
                                      touchesHardSpecs: false,
                                      hardSpecWarning: null,
                                    };
                                    return (
                                      <div key={pid} className="scw-seo-draft-row">
                                        <div className="scw-seo-before">
                                          <span>Tên gốc:</span> {prod.name}
                                        </div>
                                        <label className="scw-field">
                                          <span>Tiêu đề mới ({draft.title.length}/118 ký tự)</span>
                                          <input
                                            type="text"
                                            className="scw-input"
                                            maxLength={120}
                                            value={draft.title}
                                            onChange={(e) =>
                                              setSeoDrafts((prev) => ({
                                                ...prev,
                                                [pid]: { ...draft, title: e.target.value },
                                              }))
                                            }
                                          />
                                        </label>
                                        <label className="scw-field">
                                          <span>Đoạn giới thiệu ưu đãi thêm cuối bài</span>
                                          <textarea
                                            rows={2}
                                            className="scw-textarea"
                                            value={draft.descPatch}
                                            onChange={(e) =>
                                              setSeoDrafts((prev) => ({
                                                ...prev,
                                                [pid]: { ...draft, descPatch: e.target.value },
                                              }))
                                            }
                                          />
                                        </label>
                                        {draft.touchesHardSpecs && (
                                          <label className="scw-warn-check">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(seoSpecConfirmed[pid])}
                                              onChange={(e) =>
                                                setSeoSpecConfirmed((prev) => ({
                                                  ...prev,
                                                  [pid]: e.target.checked,
                                                }))
                                              }
                                            />
                                            <span>
                                              {draft.hardSpecWarning ||
                                                'Xác nhận đã kiểm tra thông số thật của sản phẩm này.'}
                                            </span>
                                          </label>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Advanced 2: Storefront Stage */}
                          <div className="scw-adv-item">
                            <div className="scw-adv-head">
                              <label className="scw-adv-toggle">
                                <input
                                  type="checkbox"
                                  checked={stageEnabled}
                                  onChange={(e) =>
                                    setStepEnabled((prev) => ({ ...prev, STEP_4_SEASONAL_STAGE: e.target.checked }))
                                  }
                                />
                                <div>
                                  <strong>Gắn Kệ Chiến Dịch lên trang Gian hàng</strong>
                                  <span>Thêm khu khuyến mãi vào đầu trang Shop mà không làm mất bố cục cũ.</span>
                                </div>
                              </label>
                              <button
                                type="button"
                                className="scw-expand-btn"
                                aria-expanded={Boolean(expandedSteps.STEP_4_SEASONAL_STAGE)}
                                onClick={() =>
                                  setExpandedSteps((prev) => ({
                                    ...prev,
                                    STEP_4_SEASONAL_STAGE: !prev.STEP_4_SEASONAL_STAGE,
                                  }))
                                }
                              >
                                <span>{expandedSteps.STEP_4_SEASONAL_STAGE ? 'Thu gọn' : 'Sửa chữ Kệ'}</span>
                                {expandedSteps.STEP_4_SEASONAL_STAGE ? <CaretUp size={13} aria-hidden="true" /> : <CaretDown size={13} aria-hidden="true" />}
                              </button>
                            </div>

                            {expandedSteps.STEP_4_SEASONAL_STAGE && (
                              <div className="scw-adv-body">
                                <div className="scw-form-grid">
                                  <label className="scw-field">
                                    <span>Dải thông báo đầu trang</span>
                                    <input
                                      type="text"
                                      className="scw-input"
                                      value={stageDraft.ribbonText}
                                      onChange={(e) =>
                                        setStageDraft((prev) => ({ ...prev, ribbonText: e.target.value }))
                                      }
                                    />
                                  </label>
                                  <label className="scw-field">
                                    <span>Tiêu đề lớn trên Banner</span>
                                    <input
                                      type="text"
                                      className="scw-input"
                                      value={stageDraft.campaignTitle}
                                      onChange={(e) =>
                                        setStageDraft((prev) => ({ ...prev, campaignTitle: e.target.value }))
                                      }
                                    />
                                  </label>
                                  <label className="scw-field">
                                    <span>Mô tả ngắn dưới Banner</span>
                                    <input
                                      type="text"
                                      className="scw-input"
                                      value={stageDraft.campaignSubtitle}
                                      onChange={(e) =>
                                        setStageDraft((prev) => ({ ...prev, campaignSubtitle: e.target.value }))
                                      }
                                    />
                                  </label>
                                  <label className="scw-field">
                                    <span>Tiêu đề khu sản phẩm khuyến mãi</span>
                                    <input
                                      type="text"
                                      className="scw-input"
                                      value={stageDraft.dealGridHeadline}
                                      onChange={(e) =>
                                        setStageDraft((prev) => ({ ...prev, dealGridHeadline: e.target.value }))
                                      }
                                    />
                                  </label>
                                </div>
                                {onOpenDecoration && (
                                  <button type="button" className="scw-btn-secondary" onClick={onOpenDecoration}>
                                    <PaintBrushBroad size={14} weight="bold" aria-hidden="true" />
                                    <span>Mở Trang Trí Shop (tải ảnh Banner &amp; chỉnh màu sâu)</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Advanced 3: Profit Protection Guardrails (Stock Floor & Discount Budget) */}
                          {voucherEnabled && (
                            <div className="scw-adv-item">
                              <div className="scw-adv-head">
                                <div className="scw-adv-static">
                                  <ShieldCheck size={18} weight="duotone" className="scw-adv-icon" aria-hidden="true" />
                                  <div>
                                    <strong>Giới hạn tự dừng bảo vệ lãi</strong>
                                    <span>
                                      Tự tạm dừng mã khi tồn kho dưới <strong>{stockFloor}</strong> sản phẩm hoặc tổng tiền giảm chạm{' '}
                                      <strong>{formatVnd(discountBudget)}</strong>.
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="scw-expand-btn"
                                  aria-expanded={Boolean(expandedSteps.STEP_5_GUARDRAILS)}
                                  onClick={() =>
                                    setExpandedSteps((prev) => ({
                                      ...prev,
                                      STEP_5_GUARDRAILS: !prev.STEP_5_GUARDRAILS,
                                    }))
                                  }
                                >
                                  <span>{expandedSteps.STEP_5_GUARDRAILS ? 'Thu gọn' : 'Chỉnh giới hạn'}</span>
                                  {expandedSteps.STEP_5_GUARDRAILS ? <CaretUp size={13} aria-hidden="true" /> : <CaretDown size={13} aria-hidden="true" />}
                                </button>
                              </div>

                              {expandedSteps.STEP_5_GUARDRAILS && (
                                <div className="scw-adv-body">
                                  <div className="scw-form-grid">
                                    <label className="scw-field">
                                      <span>Mức tồn kho tối thiểu (sản phẩm)</span>
                                      <input
                                        type="number"
                                        className="scw-input"
                                        min={0}
                                        step={1}
                                        value={stockFloor}
                                        onChange={(e) => setStockFloor(Math.max(0, Number(e.target.value) || 0))}
                                      />
                                      <small>Dưới mức này hệ thống dừng chạy ưu đãi để giữ hàng bán giá gốc.</small>
                                    </label>
                                    <label className="scw-field">
                                      <span>Ngân sách giảm tối đa cả đợt (₫)</span>
                                      <input
                                        type="number"
                                        className="scw-input"
                                        min={10000}
                                        step={50000}
                                        value={discountBudget}
                                        onChange={(e) =>
                                          setDiscountBudget(Math.max(10000, Number(e.target.value) || 10000))
                                        }
                                      />
                                      <small>Tổng tiền trợ giá tối đa Shop chi cho mã {voucherDraft.code}.</small>
                                    </label>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="scw-step-footer">
                        <button type="button" className="scw-btn-secondary" onClick={() => setWizardStep(1)}>
                          <ArrowLeft size={15} weight="bold" aria-hidden="true" />
                          <span>Quay lại Bước 1</span>
                        </button>
                        <button
                          type="button"
                          className="scw-btn-primary"
                          disabled={!canAdvanceFromStep2}
                          onClick={() => setWizardStep(3)}
                        >
                          <span>Tiếp tục: Kiểm tra &amp; Phát hành</span>
                          <ArrowRight size={15} weight="bold" aria-hidden="true" />
                        </button>
                      </div>
                    </section>
                  )}

                  {/* ---------- BƯỚC 3: KIỂM TRA AN TOÀN & PHÁT HÀNH ---------- */}
                  {wizardStep === 3 && playbookData && (
                    <section className="scw-card" aria-labelledby="scw-step3-heading">
                      <div className="scw-section-block">
                        <div className="scw-block-head">
                          <div>
                            <h2 id="scw-step3-heading" className="scw-title">
                              Kiểm tra an toàn trước khi bật
                            </h2>
                            <p className="scw-desc">
                              Hệ thống tự động rà soát chồng mã giảm giá, biên lợi nhuận và chất lượng sản phẩm trước khi lên sóng.
                            </p>
                          </div>
                          <button
                            type="button"
                            className="scw-btn-secondary"
                            disabled={recalculatingAi || selectedProductIds.length === 0}
                            onClick={() =>
                              void loadPlaybook(selectedSeason, {
                                productIds: selectedProductIds,
                                allowQualityOverride: overriddenFrozenIds.length > 0,
                              })
                            }
                          >
                            <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
                            <span>{recalculatingAi ? 'Đang tính lại...' : 'Tính lại bằng AI'}</span>
                          </button>
                        </div>

                        <div className="scw-check-list">
                          {livePreFlightChecks.map((ck) => (
                            <div key={ck.code} className={`scw-check-row is-${ck.severity.toLowerCase()}`}>
                              <span className={`scw-check-badge is-${ck.severity.toLowerCase()}`}>
                                {friendlySeverityLabel(ck.severity)}
                              </span>
                              <div className="scw-check-copy">
                                <strong>{ck.title}</strong>
                                <p>{ck.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>

                        {techMode && playbookData.evidenceXray?.keyMetrics && (
                          <div className="ax-ai-tech-note" style={{ marginTop: 4 }}>
                            <strong>Bằng chứng thuật toán (Evidence X-Ray):</strong>{' '}
                            {playbookData.evidenceXray.keyMetrics.slice(0, 3).join(' · ')}
                          </div>
                        )}
                      </div>

                      {voucherEnabled && matchingVouchers.length > 0 && (
                        <div className="scw-section-block scw-divider-top">
                          <h3 className="scw-subtitle">Tránh chồng mã đang hoạt động</h3>
                          <div className="scw-conflict-list">
                            {matchingVouchers.map((voucher) => (
                              <label key={voucher.code} className="scw-warn-check">
                                <input
                                  type="checkbox"
                                  checked={pausedVoucherCodes.includes(voucher.code)}
                                  onChange={(event) => {
                                    const checked = event.target.checked;
                                    setPausedVoucherCodes((previous) =>
                                      checked
                                        ? [...previous, voucher.code]
                                        : previous.filter((code) => code !== voucher.code),
                                    );
                                  }}
                                />
                                <span>Tạm dừng mã <strong>{voucher.code}</strong> đang có cùng ngưỡng áp dụng</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="scw-section-block scw-divider-top">
                        <label className={`scw-confirm-box ${confirmCampaignSpecs ? 'is-checked' : ''}`}>
                          <input
                            type="checkbox"
                            checked={confirmCampaignSpecs}
                            onChange={(event) => setConfirmCampaignSpecs(event.target.checked)}
                          />
                          <span>
                            Tôi đã xem lại danh sách <strong>{selectedProductIds.length} sản phẩm</strong>
                            {voucherEnabled ? `, mã ${voucherDraft.code} (-${voucherDraft.discountValue}%)` : ''} và đồng ý áp dụng chiến dịch này lên gian hàng.
                          </span>
                        </label>

                        <div className="scw-publish-bar">
                          <button type="button" className="scw-btn-secondary" onClick={() => setWizardStep(2)}>
                            <ArrowLeft size={15} weight="bold" aria-hidden="true" />
                            <span>Quay lại chỉnh sửa</span>
                          </button>

                          <button
                            type="button"
                            className="scw-btn-publish"
                            disabled={applyingPlaybook || selectedProductIds.length === 0 || overriddenFrozenIds.length > 0}
                            onClick={() => void handleApplyPlaybook()}
                          >
                            <Lightning size={16} weight="fill" aria-hidden="true" />
                            <span>
                              {applyingPlaybook
                                ? 'Đang phát hành lên gian hàng...'
                                : 'Phát hành chiến dịch ngay'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </section>
                  )}
                </div>

                {/* RIGHT COLUMN (STICKY): Live Mini Preview + Campaign Summary */}
                {playbookData && (
                  <aside className="scw-summary-col" aria-label="Tóm tắt và xem trước chiến dịch">
                    <div className="scw-summary-card">
                      <div className="scw-summary-head">
                        <div className="scw-summary-head-title">
                          <Storefront size={16} weight="duotone" aria-hidden="true" />
                          <strong>Xem trước trên trang Shop</strong>
                        </div>
                        {shop?.id && (
                          <a
                            href={buildShopPath(
                              shop,
                              savedCampaign ? undefined : `?previewSeason=${playbookData.seasonKey}`,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="scw-preview-link"
                          >
                            <span>Xem đầy đủ</span>
                            <ArrowSquareOut size={13} weight="bold" aria-hidden="true" />
                          </a>
                        )}
                      </div>

                      {/* Mini Live Storefront Preview */}
                      <div className="scw-preview-stage">
                        <div className="scw-preview-ribbon">
                          {stageDraft.ribbonText || `Ưu đãi ${selectedSeasonLabel} · Chính hãng MIXI Mall`}
                        </div>
                        <div className="scw-preview-hero">
                          <strong className="scw-preview-hero-title">
                            {stageDraft.campaignTitle || `${shop?.name || 'Gian hàng'} · ${selectedSeasonLabel}`}
                          </strong>
                          <p className="scw-preview-hero-sub">
                            {stageDraft.campaignSubtitle || `Tuyển chọn ${selectedProductIds.length} sản phẩm ưu đãi`}
                          </p>
                          {voucherEnabled && (
                            <div className="scw-preview-voucher">
                              <Tag size={13} weight="fill" aria-hidden="true" />
                              <span className="scw-mono">{voucherDraft.code}</span>
                              <span>· Giảm {voucherDraft.discountValue}% đơn từ {formatVnd(voucherDraft.minOrderValue)}</span>
                            </div>
                          )}
                        </div>
                        <div className="scw-preview-products">
                          {selectedProductsList.slice(0, 4).map((p) => (
                            <div key={p.id} className="scw-preview-thumb" title={p.name}>
                              {p.images?.[0] ? (
                                <img src={p.images[0]} alt={p.name} />
                              ) : (
                                <Package size={16} aria-hidden="true" />
                              )}
                            </div>
                          ))}
                          {selectedProductsList.length > 4 && (
                            <div className="scw-preview-more">+{selectedProductsList.length - 4}</div>
                          )}
                          {selectedProductsList.length === 0 && (
                            <span className="scw-preview-empty">Chưa chọn sản phẩm nào</span>
                          )}
                        </div>
                      </div>

                      {/* Structured Summary */}
                      <dl className="scw-summary-list">
                        <div>
                          <dt>Dịp chiến dịch</dt>
                          <dd>{selectedSeasonLabel}</dd>
                        </div>
                        <div>
                          <dt>Mục tiêu ưu đãi</dt>
                          <dd>
                            {selectedOptKey === 'OPTION_A_MARGIN' ? 'Giữ lãi tốt' : 'Đẩy hàng nhanh'} (-{summaryEconomics.discountPct}%)
                          </dd>
                        </div>
                        <div>
                          <dt>Sản phẩm chạy sale</dt>
                          <dd>{selectedProductIds.length} sản phẩm</dd>
                        </div>
                        <div>
                          <dt>Mã giảm giá</dt>
                          <dd className={voucherEnabled ? 'scw-mono' : undefined}>
                            {voucherEnabled ? voucherDraft.code : 'Không tạo mã'}
                          </dd>
                        </div>
                        <div>
                          <dt>Hỗ trợ thêm</dt>
                          <dd>{enabledExtrasLabels.length > 0 ? enabledExtrasLabels.join(' · ') : 'Chỉ sản phẩm & mã'}</dd>
                        </div>
                        <div className="scw-summary-highlight">
                          <dt>Lời ước tính đợt sale</dt>
                          <dd>{formatVnd(summaryEconomics.profitVnd)}</dd>
                        </div>
                      </dl>

                      {wizardStep < 3 && (
                        <button
                          type="button"
                          className="scw-btn-secondary scw-full-width"
                          disabled={selectedProductIds.length === 0}
                          onClick={() => setWizardStep(3)}
                        >
                          <span>Đi thẳng tới Bước 3 · Phát hành</span>
                          <ArrowRight size={14} weight="bold" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* ===================== TRANG 2: TRUNG TÂM NHẬP HÀNG & TỒN KHO THỰC CHIẾN ===================== */}
          {activeTab === 'INVENTORY' && inventoryData && (
            <SellerInventoryCommandCenter
              token={token}
              shop={shop}
              products={products}
              reviews={reviews}
              inventoryData={inventoryData}
              budgetInput={budgetInput}
              onBudgetInputChange={setBudgetInput}
              onReloadInventory={loadInventory}
              onChangeTab={onChangeTab}
              onRefreshWorkspace={onRefreshWorkspace}
              onFeedback={onFeedback}
              onError={setErrorMsg}
              techMode={techMode}
            />
          )}

          {/* ===================== TRANG 3: TỐI ƯU BÀI ĐĂNG & ĐÁNH GIÁ ===================== */}
          {activeTab === 'DOCTOR' && doctorData && (
            <div className="sai-root">
              {/* Clean 2-Task Segmented Bar */}
              <div className="sai-subtabs" role="tablist" aria-label="Công cụ tối ưu bài và đánh giá">
                <button
                  type="button"
                  role="tab"
                  aria-selected={doctorSubTab === 'LISTINGS'}
                  className={`sai-subtab-btn ${doctorSubTab === 'LISTINGS' ? 'is-active' : ''}`}
                  onClick={() => setDoctorSubTab('LISTINGS')}
                >
                  <ShieldCheck size={16} weight={doctorSubTab === 'LISTINGS' ? 'fill' : 'duotone'} aria-hidden="true" />
                  <span>Sửa bài sản phẩm</span>
                  <span className="sai-subtab-count">{doctorData.diagnoses.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={doctorSubTab === 'REVIEWS'}
                  className={`sai-subtab-btn ${doctorSubTab === 'REVIEWS' ? 'is-active' : ''}`}
                  onClick={() => setDoctorSubTab('REVIEWS')}
                >
                  <ChatCircleText size={16} weight={doctorSubTab === 'REVIEWS' ? 'fill' : 'duotone'} aria-hidden="true" />
                  <span>Trả lời đánh giá gấp</span>
                  <span className="sai-subtab-count">{doctorData.prioritizedReviews.length}</span>
                </button>
              </div>

              {/* SUB-TAB 1: MASTER-DETAIL PRODUCT LISTING OPTIMIZER */}
              {doctorSubTab === 'LISTINGS' && (
                <div className="sai-master-detail">
                  {/* Left Master Product List */}
                  <aside className="scw-card sai-master-col" aria-label="Danh sách sản phẩm cần tối ưu">
                    <div className="sai-master-head">
                      <h2 className="scw-subtitle">Sản phẩm cần tối ưu ({doctorData.diagnoses.length})</h2>
                      <p className="scw-desc">Chọn một sản phẩm để xem 4 trụ điểm và áp dụng sửa nhanh.</p>
                    </div>
                    <div className="sai-master-list">
                      {doctorData.diagnoses.map((diag) => {
                        const isSelected = activeDoctorDiag?.productId === diag.productId;
                        const thumb = productThumbMap.get(diag.productId);
                        const gain = Math.max(0, diag.healthScoreAfter - diag.healthScoreBefore);
                        return (
                          <button
                            key={diag.productId}
                            type="button"
                            className={`sai-master-item ${isSelected ? 'is-selected' : ''}`}
                            aria-current={isSelected ? 'true' : undefined}
                            onClick={() => setSelectedDoctorProdId(diag.productId)}
                          >
                            <div className="sai-thumb">
                              {thumb ? (
                                <img src={thumb} alt="" />
                              ) : (
                                <Package size={16} aria-hidden="true" />
                              )}
                            </div>
                            <div className="sai-master-copy">
                              <strong>{diag.productName}</strong>
                              <div className="sai-master-meta">
                                <span>
                                  {diag.healthScoreBefore} → <b>{diag.healthScoreAfter}/100</b>
                                </span>
                                {gain > 0 && <span className="sai-gain-tag">+{gain}đ</span>}
                              </div>
                            </div>
                            <span
                              className={`sai-status-badge ${
                                diag.skuShieldStatus === 'WARNING' ? 'is-warn' : 'is-safe'
                              }`}
                            >
                              {diag.skuShieldStatus === 'WARNING' ? 'Cần sửa' : 'Ổn'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </aside>

                  {/* Right Selected Product Detail Workspace */}
                  <section className="scw-card sai-detail-col" aria-label="Chi tiết chấm điểm và sửa bài">
                    {activeDoctorDiag ? (
                      <>
                        <div className="scw-block-head">
                          <div className="sai-detail-title-row">
                            <div className="sai-thumb is-lg">
                              {productThumbMap.get(activeDoctorDiag.productId) ? (
                                <img src={productThumbMap.get(activeDoctorDiag.productId)} alt="" />
                              ) : (
                                <Package size={20} aria-hidden="true" />
                              )}
                            </div>
                            <div>
                              <h2 className="scw-title">{activeDoctorDiag.productName}</h2>
                              <p className="scw-desc">
                                Điểm hiện tại: <strong>{activeDoctorDiag.healthScoreBefore}/100</strong> → Có thể đạt{' '}
                                <strong className="sai-text-blue">{activeDoctorDiag.healthScoreAfter}/100</strong>
                                {techMode ? ` · Impact Priority ${activeDoctorDiag.impactPriorityScore}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="sai-detail-badges">
                            <span
                              className={`sai-status-badge ${
                                activeDoctorDiag.skuShieldStatus === 'WARNING' ? 'is-warn' : 'is-safe'
                              }`}
                            >
                              {activeDoctorDiag.skuShieldStatus === 'WARNING' ? 'Cần cải thiện' : 'Đang ổn'}
                            </span>
                            {techMode && <span className="sai-tech-pill">4-Pillar · Spec Guardrail</span>}
                          </div>
                        </div>

                        {/* 4-Pillar Health Bars */}
                        <div className="sai-pillars-grid">
                          {[
                            { label: 'Hình ảnh rõ nét', val: activeDoctorDiag.pillarScores.visualClarityAndHonesty },
                            { label: 'Tiêu đề dễ tìm', val: activeDoctorDiag.pillarScores.seoTitleAndKeywords },
                            { label: 'Mô tả giảm hoàn đơn', val: activeDoctorDiag.pillarScores.returnPreventionCompleteness },
                            { label: 'An toàn quy định', val: activeDoctorDiag.pillarScores.legalClaimAndSpecSafety },
                          ].map((pl) => (
                            <div key={pl.label} className="sai-pillar-cell">
                              <div className="sai-pillar-top">
                                <span>{pl.label}</span>
                                <strong>{pl.val}/25</strong>
                              </div>
                              <div className="sai-bar-track">
                                <div
                                  className="sai-bar-fill"
                                  style={{ width: `${Math.min(100, Math.max(0, (pl.val / 25) * 100))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Actionable Modular Fixes */}
                        <div className="scw-section-block scw-divider-top">
                          <h3 className="scw-subtitle">
                            Gợi ý sửa nhanh ({activeDoctorDiag.modularFixes.length} mục)
                          </h3>
                          {activeDoctorDiag.modularFixes.length > 0 ? (
                            <div className="sai-fix-list">
                              {activeDoctorDiag.modularFixes.map((fix) => {
                                const fKey = `${activeDoctorDiag.productId}:${fix.fixKey}`;
                                const isDone = Boolean(appliedFixes[fKey]);
                                const isBusy = busyFixKey === fKey;
                                return (
                                  <div key={fix.fixKey} className="sai-fix-row">
                                    <div className="sai-fix-head">
                                      <strong>{fix.title}</strong>
                                      <span className="sai-status-badge is-safe">+{fix.scoreDelta} điểm</span>
                                    </div>
                                    <p className="sai-fix-preview">{fix.afterText}</p>

                                    {fix.touchesHardSpecs && (
                                      <label className="scw-warn-check">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(specConfirmedMap[fKey])}
                                          onChange={(e) =>
                                            setSpecConfirmedMap((prev) => ({
                                              ...prev,
                                              [fKey]: e.target.checked,
                                            }))
                                          }
                                        />
                                        <span>
                                          Lưu ý thông số sản phẩm: Tôi xác nhận đã kiểm tra đúng nhãn/thông số thật trước khi lưu.
                                        </span>
                                      </label>
                                    )}

                                    <div className="sai-fix-actions">
                                      <button
                                        type="button"
                                        className={isDone ? 'sai-btn-done' : 'scw-btn-primary'}
                                        disabled={isDone || isBusy || (fix.touchesHardSpecs && !specConfirmedMap[fKey])}
                                        onClick={() => void handleApplyModularFix(activeDoctorDiag.productId, fix)}
                                      >
                                        {isDone ? (
                                          <>
                                            <Check size={14} weight="bold" aria-hidden="true" />
                                            <span>Đã cập nhật lên bài</span>
                                          </>
                                        ) : isBusy ? (
                                          <span>Đang lưu...</span>
                                        ) : (
                                          <span>Áp dụng sửa ngay</span>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="sai-empty-callout">
                              <CheckCircle size={18} weight="fill" aria-hidden="true" />
                              <span>Bài đăng sản phẩm này đã đầy đủ thông tin chuẩn chỉnh.</span>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="sai-empty-callout">
                        <span>Chưa có sản phẩm nào cần tối ưu lúc này.</span>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* SUB-TAB 2: URGENT CUSTOMER REVIEWS WITH EDITABLE AI DRAFT REPLY */}
              {doctorSubTab === 'REVIEWS' && (
                <section className="scw-card" aria-labelledby="sai-reviews-heading">
                  <div className="scw-block-head">
                    <div>
                      <h2 id="sai-reviews-heading" className="scw-title">
                        Đánh giá cần trả lời gấp ({doctorData.prioritizedReviews.length})
                      </h2>
                      <p className="scw-desc">
                        Ưu tiên những bình luận có ảnh chụp hoặc ảnh hưởng cao tới quyết định mua. Bạn có thể chỉnh sửa trực tiếp câu trả lời AI trước khi đăng.
                      </p>
                    </div>
                    <span className="sai-status-badge is-warn">
                      Đã lọc {doctorData.spamQuarantineCount} đánh giá ảo
                    </span>
                  </div>

                  {techMode && (
                    <div className="ax-ai-tech-note">
                      <strong>Thuật toán xếp hạng:</strong> Công thức ưu tiên `P_i (0–100)` cộng `+10đ` bằng chứng ảnh, lọc Spam Quarantine &amp; soạn nháp theo cảm xúc BamiBERT v3.
                    </div>
                  )}

                  {doctorData.prioritizedReviews.length > 0 ? (
                    <div className="sai-review-list">
                      {doctorData.prioritizedReviews.slice(0, 8).map((rv) => {
                        const isSent = Boolean(repliedReviews[rv.reviewId]);
                        const defaultReply = rv.suggestedDraftReply ?? '';
                        const currentDraft =
                          replyDrafts[rv.reviewId] !== undefined ? replyDrafts[rv.reviewId] : defaultReply;
                        const isEdited =
                          replyDrafts[rv.reviewId] !== undefined &&
                          replyDrafts[rv.reviewId] !== defaultReply;

                        return (
                          <article key={rv.reviewId} className="sai-review-row">
                            <div className="sai-review-head">
                              <div className="sai-review-author">
                                <strong>{rv.buyerDisplayName}</strong>
                                <span className="sai-star-pill" aria-label={`${rv.rating} sao`}>
                                  <Star size={13} weight="fill" aria-hidden="true" />
                                  <span>{rv.rating}/5</span>
                                </span>
                              </div>
                              <div className="sai-review-badges">
                                {rv.hasPhotoEvidence && (
                                  <span className="sai-status-badge is-info">
                                    <Camera size={12} weight="bold" aria-hidden="true" />
                                    <span>Có ảnh chụp</span>
                                  </span>
                                )}
                                {techMode && <span className="sai-tech-pill">P_i = {rv.priorityScore}</span>}
                              </div>
                            </div>

                            <blockquote className="sai-review-quote">“{rv.content}”</blockquote>

                            <div className="sai-reply-editor">
                              <div className="sai-reply-label-row">
                                <label htmlFor={`sai-reply-${rv.reviewId}`}>
                                  Câu trả lời dự kiến (có thể sửa lại trước khi đăng)
                                </label>
                                {isEdited && !isSent && (
                                  <button
                                    type="button"
                                    className="sai-reset-link"
                                    onClick={() =>
                                      setReplyDrafts((prev) => ({
                                        ...prev,
                                        [rv.reviewId]: defaultReply,
                                      }))
                                    }
                                  >
                                    <ArrowCounterClockwise size={12} weight="bold" aria-hidden="true" />
                                    <span>Khôi phục gợi ý AI</span>
                                  </button>
                                )}
                              </div>
                              <textarea
                                id={`sai-reply-${rv.reviewId}`}
                                rows={3}
                                className="scw-textarea"
                                disabled={isSent}
                                value={currentDraft}
                                placeholder="Nhập phản hồi gửi tới khách hàng..."
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [rv.reviewId]: e.target.value,
                                  }))
                                }
                              />
                              <div className="sai-fix-actions">
                                <button
                                  type="button"
                                  className={isSent ? 'sai-btn-done' : 'scw-btn-primary'}
                                  disabled={
                                    isSent ||
                                    busyFixKey === `rev:${rv.reviewId}` ||
                                    currentDraft.trim().length < 2
                                  }
                                  onClick={() =>
                                    void handlePublishPriorityReply(rv.reviewId, currentDraft.trim())
                                  }
                                >
                                  {isSent ? (
                                    <>
                                      <Check size={14} weight="bold" aria-hidden="true" />
                                      <span>Đã đăng phản hồi</span>
                                    </>
                                  ) : busyFixKey === `rev:${rv.reviewId}` ? (
                                    <span>Đang đăng...</span>
                                  ) : (
                                    <span>Đăng câu trả lời này</span>
                                  )}
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="sai-empty-callout">
                      <CheckCircle size={18} weight="fill" aria-hidden="true" />
                      <span>Tuyệt vời — hiện không có đánh giá ưu tiên nào chờ phản hồi gấp.</span>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* ===================== TRANG 4: SO SÁNH VỚI ĐỐI THỦ CÙNG NGÀNH ===================== */}
          {activeTab === 'RADAR' && radarData && (
            <div className="sai-root">
              <div className="sai-grid-2col is-radar">
                {/* LEFT COLUMN: MIXI Royal Blue Radar Chart + Price Positioning */}
                <section className="scw-card" aria-labelledby="sai-radar-heading">
                  <div className="scw-block-head">
                    <div>
                      <h2 id="sai-radar-heading" className="scw-title">
                        Biểu đồ so sánh 8 tiêu chí ngành
                      </h2>
                      <p className="scw-desc">
                        Vùng <strong className="sai-text-blue">xanh dương</strong> là điểm hiện tại của gian hàng bạn; đường{' '}
                        <strong>nét đứt</strong> là mức trung bình các gian hàng cùng ngành (ẩn danh).
                      </p>
                    </div>
                    <span
                      className={`sai-status-badge ${radarData.kAnonymitySatisfied ? 'is-safe' : 'is-warn'}`}
                    >
                      {radarData.kAnonymitySatisfied
                        ? techMode
                          ? `k-anonymity Đạt (${radarData.activePeerShopCount} shop)`
                          : `Ẩn danh (${radarData.activePeerShopCount} shop)`
                        : `Chưa đủ nhóm (${radarData.activePeerShopCount}/3)`}
                    </span>
                  </div>

                  {radarData.privacyNotice && (
                    <div className="scw-check-row is-warning">
                      <ShieldWarning size={16} weight="fill" aria-hidden="true" />
                      <div className="scw-check-copy">
                        <p>{radarData.privacyNotice}</p>
                      </div>
                    </div>
                  )}

                  <div className="sai-radar-stage">
                    <CompetitiveRadarSvg
                      axes={radarData.axes}
                      showCategory={radarData.kAnonymitySatisfied}
                    />
                    <div className="sai-chart-legend">
                      <span>
                        <i className="sai-legend-swatch is-line" />
                        Gian hàng của bạn
                      </span>
                      {radarData.kAnonymitySatisfied && (
                        <span>
                          <i className="sai-legend-swatch is-dashed" />
                          Trung bình cùng ngành
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Price Position Comparison */}
                  <div className="sai-price-grid">
                    <div className="sai-price-box">
                      <span>Mức giá phổ biến của shop bạn</span>
                      <strong>{formatVnd(radarData.shopMedianPriceVnd)}</strong>
                    </div>
                    <div className="sai-price-box">
                      <span>Mặt bằng giá cùng ngành</span>
                      <strong>
                        {radarData.categoryMedianPriceVnd
                          ? formatVnd(radarData.categoryMedianPriceVnd)
                          : 'Đang ẩn để bảo mật'}
                      </strong>
                    </div>
                  </div>
                </section>

                {/* RIGHT COLUMN: Actionable Recommendations + 8-Axis Visual Progress Breakdown */}
                <div className="sai-stack-col">
                  {/* Actionable Summary Card: Strengths vs Weaknesses + Quick Shortcuts */}
                  <section className="scw-card" aria-labelledby="sai-action-heading">
                    <div className="scw-block-head">
                      <div>
                        <h2 id="sai-action-heading" className="scw-title">
                          Việc nên làm ngay
                        </h2>
                        <p className="scw-desc">
                          Dựa trên so sánh với nhóm shop cùng ngành, ưu tiên xử lý điểm yếu trước rồi nhấn mạnh lợi thế khi chạy chiến dịch.
                        </p>
                      </div>
                      {techMode && <span className="sai-tech-pill">BamiBERT v3 · {radarData.category}</span>}
                    </div>

                    <div className="sai-sw-grid">
                      <div className="sai-sw-box is-strength">
                        <div className="sai-sw-head">
                          <TrendUp size={15} weight="bold" aria-hidden="true" />
                          <strong>Lợi thế nổi bật</strong>
                        </div>
                        {radarBreakdown.strengths.length > 0 ? (
                          <ul>
                            {radarBreakdown.strengths.map((ax) => (
                              <li key={ax.aspect}>
                                <span>{viAspectLabel(ax.aspect, ax.labelVi)}</span>
                                <b>+{ax.deltaPercent}%</b>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="sai-sw-empty">Đang thu thập thêm đánh giá để xác định lợi thế vượt trội.</p>
                        )}
                      </div>

                      <div className="sai-sw-box is-weakness">
                        <div className="sai-sw-head">
                          <TrendDown size={15} weight="bold" aria-hidden="true" />
                          <strong>Điểm cần cải thiện</strong>
                        </div>
                        {radarBreakdown.weaknesses.length > 0 ? (
                          <ul>
                            {radarBreakdown.weaknesses.map((ax) => (
                              <li key={ax.aspect}>
                                <span>{viAspectLabel(ax.aspect, ax.labelVi)}</span>
                                <b>{ax.deltaPercent}%</b>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="sai-sw-empty">Cả 8 tiêu chí đều đang bằng hoặc cao hơn mặt bằng ngành.</p>
                        )}
                      </div>
                    </div>

                    <div className="sai-action-row">
                      <button
                        type="button"
                        className="scw-btn-primary"
                        onClick={() => onChangeTab('DOCTOR')}
                      >
                        <ShieldCheck size={15} weight="fill" aria-hidden="true" />
                        <span>Sửa bài &amp; Đánh giá</span>
                        <ArrowRight size={14} weight="bold" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="scw-btn-secondary"
                        onClick={() => onChangeTab('PLAYBOOK')}
                      >
                        <Sparkle size={15} weight="duotone" aria-hidden="true" />
                        <span>Tạo chiến dịch nổi bật lợi thế</span>
                      </button>
                    </div>
                  </section>

                  {/* 8-Axis Visual Bar Table */}
                  <section className="scw-card" aria-labelledby="sai-axes-heading">
                    <h2 id="sai-axes-heading" className="scw-subtitle">
                      Chi tiết 8 tiêu chí so với ngành
                    </h2>

                    <div className="sai-radar-list">
                      {radarData.axes.map((ax) => {
                        const hasDelta = ax.deltaPercent !== null && ax.deltaPercent !== undefined;
                        const isPos = hasDelta && (ax.deltaPercent ?? 0) >= 0;
                        const avgPct = ax.categoryAvgPercent ?? null;
                        return (
                          <div key={ax.aspect} className="sai-radar-item">
                            <div className="sai-radar-item-top">
                              <span className="sai-radar-item-label">
                                {viAspectLabel(ax.aspect, ax.labelVi)}
                              </span>
                              <div className="sai-radar-item-nums">
                                <strong>{ax.shopScorePercent}%</strong>
                                <span
                                  className={`sai-delta-text ${
                                    !hasDelta ? 'is-neutral' : isPos ? 'is-pos' : 'is-neg'
                                  }`}
                                >
                                  {!hasDelta
                                    ? 'Chưa đủ dữ liệu'
                                    : `${isPos ? '+' : ''}${ax.deltaPercent}% so với ngành`}
                                </span>
                              </div>
                            </div>
                            <div className="sai-bar-track is-bench">
                              <div
                                className="sai-bar-fill"
                                style={{ width: `${Math.min(100, Math.max(0, ax.shopScorePercent))}%` }}
                              />
                              {radarData.kAnonymitySatisfied && avgPct !== null && (
                                <span
                                  className="sai-bench-marker"
                                  style={{ left: `${Math.min(100, Math.max(0, avgPct))}%` }}
                                  title={`Trung bình ngành: ${avgPct}%`}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {techMode && (
                      <div className="ax-ai-tech-note">
                        <strong>Cơ chế ẩn danh:</strong> Chỉ hiển thị trung vị &amp; đường đối chuẩn ngành khi có tối thiểu <code>k &gt;= 3</code> gian hàng cùng ngành hoạt động, chặn tuyệt đối truy vấn chéo đối thủ cụ thể (RBAC).
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
