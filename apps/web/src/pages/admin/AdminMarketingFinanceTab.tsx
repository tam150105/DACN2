import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowClockwise,
  ArrowDown,
  ArrowSquareOut,
  ArrowUp,
  CheckCircle,
  Clock,
  Coin,
  Crown,
  Flame,
  Image,
  Images,
  Lightning,
  Lock,
  MagicWand,
  Megaphone,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sparkle,
  Star,
  Ticket,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  AdminFinanceDto,
  AdminProductRowDto,
  fetchAdminFinance,
  fetchAdminMarketing,
  fetchAdminProducts,
  PlatformCommissionRatesDto,
  PlatformTopSloganDto,
  PlatformUiThemePackDto,
  UiThemePackMode,
  updateAdminCommissionRates,
  updateAdminTopSlogan,
  updateAdminUiThemePack,
} from '../../services/adminApi';
import { TopSloganBar } from '../../components/TopSloganBar';
import {
  AdminCampaignDashboardDto,
  AdminCampaignRowDto,
  adminQuickAddProductToCampaign,
  buildClientPresetVisualPack,
  CAMPAIGN_ITEM_STATUS_LABELS_VI,
  CAMPAIGN_PLACEMENT_LABELS_VI,
  CAMPAIGN_STATUS_LABELS_VI,
  CAMPAIGN_THEME_LABELS_VI,
  CAMPAIGN_THEME_SWATCHES,
  CampaignBannerPlacement,
  CampaignFlashSlotDto,
  CampaignHeroSlideDto,
  CampaignSectionBannerDto,
  createAdminCampaign,
  createAdminPlatformVoucher,
  FALLBACK_CURATED_SECTION_VISUALS,
  fetchAdminCampaignDashboard,
  PlatformCampaignItemStatus,
  PlatformCampaignStatus,
  PlatformCampaignTheme,
  PlatformVoucherFundingType,
  reviewAdminCampaignNomination,
  updateAdminCampaign,
  updateAdminPlatformVoucher,
  uploadAdminCampaignBanner,
} from '../../services/campaignApi';
import { formatVnd, ProductCategory } from '../../services/catalogApi';

type MarketingSubTab = 'campaigns' | 'nominations' | 'platform_vouchers' | 'shop_vouchers' | 'top_slogan' | 'ui_theme_pack';

const SLOGAN_COLOR_PRESETS = [
  { label: 'Tiki Mint', bgColor: '#eafbf1', textColor: '#0a68ff' },
  { label: 'Mixi Ocean', bgColor: '#eff6ff', textColor: '#1d4ed8' },
  { label: 'Midnight Pro', bgColor: '#0f172a', textColor: '#38bdf8' },
  { label: 'Warm Sunset', bgColor: '#fff7ed', textColor: '#c2410c' },
];

const DEFAULT_SLOTS: CampaignFlashSlotDto[] = [
  { slotId: '00:00', label: '00:00 · Mở bát đêm', startHour: 0, endHour: 12, enabled: true },
  { slotId: '12:00', label: '12:00 · Săn Deal trưa', startHour: 12, endHour: 20, enabled: true },
  { slotId: '20:00', label: '20:00 · Giờ vàng tối', startHour: 20, endHour: 24, enabled: true },
];

const CATEGORY_OPTIONS: Array<{ value: ProductCategory; label: string }> = [
  { value: 'FASHION', label: 'Thời trang' },
  { value: 'LIPSTICK', label: 'Son môi' },
  { value: 'SKINCARE', label: 'Skincare' },
];

function toDatetimeLocal(iso: string | null | undefined, fallbackOffsetDays = 0): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + fallbackOffsetDays * 86400_000);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function themePreviewClass(theme: PlatformCampaignTheme): string {
  if (theme === 'MEGA_CRIMSON') return 'is-mega';
  if (theme === 'MIDNIGHT_GOLD') return 'is-midnight';
  if (theme === 'TIKI_CYBER_BLUE') return 'is-cyber';
  if (theme === 'TIKI_WARM_MARKET') return 'is-warm';
  if (theme === 'NOEL_FESTIVE') return 'is-noel';
  return 'is-atelier';
}

function makeTempId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface AdminMarketingTabProps {
  token: string;
  onMutated: () => void;
}

export function AdminMarketingTab({ token, onMutated }: AdminMarketingTabProps) {
  const [dashboard, setDashboard] = useState<AdminCampaignDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<MarketingSubTab>('campaigns');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Campaign create/edit form state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [cName, setCName] = useState('');
  const [cBadge, setCBadge] = useState('SIÊU HỘI SÀN');
  const [cSubtitle, setCSubtitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cBannerUrl, setCBannerUrl] = useState('/campaigns/meta26/hero-midnight-gold.jpg');
  const [cHeroBanners, setCHeroBanners] = useState<CampaignHeroSlideDto[]>([]);
  const [cSectionBanners, setCSectionBanners] = useState<CampaignSectionBannerDto[]>([]);
  const [heroUrlDraft, setHeroUrlDraft] = useState('');
  const [secUrlDraft, setSecUrlDraft] = useState('');
  const [secPlacementDraft, setSecPlacementDraft] = useState<CampaignBannerPlacement>('PROMO_GRID_2');
  const [secPresetTab, setSecPresetTab] = useState<'ALL' | 'RIBBON' | 'PROMO'>('ALL');
  const [uploadingSectionBanner, setUploadingSectionBanner] = useState(false);
  const [cTheme, setCTheme] = useState<PlatformCampaignTheme>('MIDNIGHT_GOLD');
  const [cStatus, setCStatus] = useState<PlatformCampaignStatus>('REGISTRATION_OPEN');
  const [cFeatured, setCFeatured] = useState(false);
  const [cStartsAt, setCStartsAt] = useState(() => toDatetimeLocal(null, 0));
  const [cEndsAt, setCEndsAt] = useState(() => toDatetimeLocal(null, 10));
  const [cRegEndsAt, setCRegEndsAt] = useState(() => toDatetimeLocal(null, 8));
  const [cLockHours, setCLockHours] = useState(24);
  const [cSlots, setCSlots] = useState<CampaignFlashSlotDto[]>(DEFAULT_SLOTS);
  const [cMinDiscount, setCMinDiscount] = useState(15);
  const [cMinTrust, setCMinTrust] = useState(75);
  const [cMaxPenalty, setCMaxPenalty] = useState(6);
  const [cMinStock, setCMinStock] = useState(5);
  const [cBadgeRule, setCBadgeRule] = useState<'ALL' | 'MALL_ONLY' | 'PREFERRED_OR_MALL'>('ALL');
  const [cAllowedCats, setCAllowedCats] = useState<ProductCategory[]>([]);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);

  // Nomination queue filters & rejection modal
  const [nomStatusFilter, setNomStatusFilter] = useState<'ALL' | PlatformCampaignItemStatus>('PENDING');
  const [nomCampaignFilter, setNomCampaignFilter] = useState<string>('ALL');
  const [rejectTarget, setRejectTarget] = useState<{ id: string; productName: string } | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  // Quick-add product into campaign (Admin curation)
  const [quickProducts, setQuickProducts] = useState<AdminProductRowDto[]>([]);
  const [quickCampaignId, setQuickCampaignId] = useState('');
  const [quickProductId, setQuickProductId] = useState('');
  const [quickSlotId, setQuickSlotId] = useState('20:00');
  const [quickPrice, setQuickPrice] = useState('');
  const [quickQuota, setQuickQuota] = useState('25');
  const [quickAdding, setQuickAdding] = useState(false);

  // Platform Voucher creation form
  const [vCode, setVCode] = useState('');
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vCampaignId, setVCampaignId] = useState('');
  const [vFunding, setVFunding] = useState<PlatformVoucherFundingType>('PLATFORM_100');
  const [vPlatformShare, setVPlatformShare] = useState(50);
  const [vDiscountType, setVDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [vDiscountVal, setVDiscountVal] = useState(12);
  const [vMaxDiscount, setVMaxDiscount] = useState(60000);
  const [vMinOrder, setVMinOrder] = useState(250000);
  const [vUsageLimit, setVUsageLimit] = useState(300);
  const [vBudgetCap, setVBudgetCap] = useState(15000000);
  const [vEndsAt, setVEndsAt] = useState(() => toDatetimeLocal(null, 14));
  const [vCats, setVCats] = useState<ProductCategory[]>([]);
  const [savingVoucher, setSavingVoucher] = useState(false);

  // Top Slogan Marquee state
  const [sloganEnabled, setSloganEnabled] = useState(true);
  const [sloganText, setSloganText] = useState(
    'Freeship 100K cho đơn từ 99K, mua ngay không lo phí ship  •  MIXI Chính Hãng 100% — Đổi trả miễn phí 30 ngày  •  Kiểm duyệt đánh giá AI minh bạch',
  );
  const [sloganLinkUrl, setSloganLinkUrl] = useState('/account?tab=vouchers');
  const [sloganBgColor, setSloganBgColor] = useState('#eafbf1');
  const [sloganTextColor, setSloganTextColor] = useState('#0a68ff');
  const [sloganSpeed, setSloganSpeed] = useState(26);
  const [savingSlogan, setSavingSlogan] = useState(false);

  // Seasonal UI Theme Pack (Meta 2026 vs Christmas Noel 2026)
  const [uiPack, setUiPack] = useState<UiThemePackMode>('CHRISTMAS_2026');
  const [snowfallEnabled, setSnowfallEnabled] = useState(true);
  const [savingUiPack, setSavingUiPack] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchAdminMarketing(token)
      .then((res) => {
        if (!alive) return;
        if (res.topSlogan) {
          setSloganEnabled(res.topSlogan.enabled);
          setSloganText(res.topSlogan.text);
          setSloganLinkUrl(res.topSlogan.linkUrl);
          setSloganBgColor(res.topSlogan.bgColor);
          setSloganTextColor(res.topSlogan.textColor);
          setSloganSpeed(res.topSlogan.speedSeconds);
        }
        if (res.uiThemePack) {
          setUiPack(res.uiThemePack.pack);
          setSnowfallEnabled(res.uiThemePack.snowfallEnabled);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token]);

  async function handleSaveUiThemePack(nextPack: UiThemePackMode, nextSnow: boolean) {
    setSavingUiPack(true);
    setNotice(null);
    try {
      const saved: PlatformUiThemePackDto = await updateAdminUiThemePack(token, {
        pack: nextPack,
        snowfallEnabled: nextPack === 'CHRISTMAS_2026' ? nextSnow : false,
      });
      setUiPack(saved.pack);
      setSnowfallEnabled(saved.snowfallEnabled);
      window.dispatchEvent(new CustomEvent('mixi-ui-theme-pack-updated', { detail: saved }));
      setNotice({
        type: 'ok',
        text:
          saved.pack === 'CHRISTMAS_2026'
            ? 'Đã áp dụng Bộ Giáng Sinh Noel 2026 lên toàn bộ giao diện người mua!'
            : 'Đã chuyển toàn bộ giao diện người mua về Bộ Meta 2026 Thường (Liquid-Glass + 3D Clay)!',
      });
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu bộ giao diện toàn sàn.',
      });
    } finally {
      setSavingUiPack(false);
    }
  }

  async function handleSaveTopSlogan(e: FormEvent) {
    e.preventDefault();
    if (!sloganText.trim()) {
      setNotice({ type: 'err', text: 'Vui lòng nhập nội dung slogan chạy chữ.' });
      return;
    }
    setSavingSlogan(true);
    setNotice(null);
    try {
      const saved: PlatformTopSloganDto = await updateAdminTopSlogan(token, {
        enabled: sloganEnabled,
        text: sloganText.trim(),
        linkUrl: sloganLinkUrl.trim(),
        bgColor: sloganBgColor,
        textColor: sloganTextColor,
        speedSeconds: sloganSpeed,
      });
      window.dispatchEvent(new CustomEvent('mixi-top-slogan-updated', { detail: saved }));
      setNotice({
        type: 'ok',
        text: saved.enabled
          ? 'Đã lưu & áp dụng thanh slogan chạy chữ lên đầu trang mua sắm!'
          : 'Đã lưu và tạm tắt thanh slogan chạy chữ.',
      });
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu cấu hình slogan.',
      });
    } finally {
      setSavingSlogan(false);
    }
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminCampaignDashboard(token);
      setDashboard(data);
      if (!quickCampaignId && data.campaigns[0]) {
        setQuickCampaignId(data.campaigns[0].id);
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được trung tâm chiến dịch.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, quickCampaignId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (subTab !== 'nominations' || quickProducts.length > 0) return;
    void fetchAdminProducts(token, { status: 'ACTIVE' })
      .then((rows) => setQuickProducts(rows.slice(0, 60)))
      .catch(() => {});
  }, [subTab, token, quickProducts.length]);

  function openNewCampaignEditor() {
    const initTheme: PlatformCampaignTheme = 'TIKI_CYBER_BLUE';
    const presetPack = buildClientPresetVisualPack(initTheme, 'SIÊU HỘI MIXI');
    setEditingCampaignId(null);
    setCName('');
    setCBadge('SIÊU HỘI MIXI');
    setCSubtitle('Ưu đãi đa gian hàng · Sản phẩm chính hãng kiểm duyệt AI');
    setCDesc('Chiến dịch chính thức toàn sàn MIXI kết hợp Flash Sale 3 khung giờ và Voucher đồng tài trợ.');
    setCBannerUrl(presetPack.heroBanners[0]?.imageUrl ?? '/campaigns/meta26/hero-cyber-legend.jpg');
    setCHeroBanners(presetPack.heroBanners);
    setCSectionBanners(presetPack.sectionBanners);
    setHeroUrlDraft('');
    setSecUrlDraft('');
    setCTheme(initTheme);
    setCStatus('REGISTRATION_OPEN');
    setCFeatured(false);
    setCStartsAt(toDatetimeLocal(null, 0));
    setCEndsAt(toDatetimeLocal(null, 10));
    setCRegEndsAt(toDatetimeLocal(null, 8));
    setCLockHours(24);
    setCSlots(DEFAULT_SLOTS.map((s) => ({ ...s })));
    setCMinDiscount(15);
    setCMinTrust(75);
    setCMaxPenalty(6);
    setCMinStock(5);
    setCBadgeRule('ALL');
    setCAllowedCats([]);
    setEditorOpen(true);
  }

  function openEditCampaign(camp: AdminCampaignRowDto) {
    const fallbackPack = buildClientPresetVisualPack(camp.theme, camp.badgeText);
    const slides =
      camp.heroBanners && camp.heroBanners.length > 0
        ? camp.heroBanners.map((s) => ({ ...s }))
        : [
            {
              id: makeTempId('hero'),
              imageUrl: camp.bannerImageUrl || fallbackPack.heroBanners[0].imageUrl,
              alt: camp.name,
              isFullArt: false,
            },
          ];
    const sections =
      camp.sectionBanners !== undefined
        ? camp.sectionBanners.map((s) => ({ ...s }))
        : fallbackPack.sectionBanners;

    setEditingCampaignId(camp.id);
    setCName(camp.name);
    setCBadge(camp.badgeText);
    setCSubtitle(camp.subtitle);
    setCDesc(camp.description);
    setCBannerUrl(slides[0]?.imageUrl || camp.bannerImageUrl || '/campaigns/meta26/hero-midnight-gold.jpg');
    setCHeroBanners(slides);
    setCSectionBanners(sections);
    setHeroUrlDraft('');
    setSecUrlDraft('');
    setCTheme(camp.theme);
    setCStatus(camp.status);
    setCFeatured(camp.isFeaturedOnHome);
    setCStartsAt(toDatetimeLocal(camp.startsAt));
    setCEndsAt(toDatetimeLocal(camp.endsAt));
    setCRegEndsAt(toDatetimeLocal(camp.registrationEndsAt));
    setCLockHours(camp.lockPriceBeforeHours ?? 24);
    setCSlots(camp.flashSlots.length > 0 ? camp.flashSlots.map((s) => ({ ...s })) : DEFAULT_SLOTS);
    setCMinDiscount(camp.rules.minDiscountPct);
    setCMinTrust(camp.rules.minTrustScorePct);
    setCMaxPenalty(camp.rules.maxPenaltyPoints);
    setCMinStock(camp.rules.minStockPerItem);
    setCBadgeRule(camp.rules.badgeRestriction);
    setCAllowedCats(camp.rules.allowedCategories ?? []);
    setEditorOpen(true);
  }

  function applyThemeVisualPack(nextTheme: PlatformCampaignTheme) {
    const pack = buildClientPresetVisualPack(nextTheme, cBadge || cName || 'SIÊU HỘI MIXI');
    setCTheme(nextTheme);
    setCHeroBanners(pack.heroBanners);
    setCSectionBanners(pack.sectionBanners);
    if (pack.heroBanners[0]?.imageUrl) {
      setCBannerUrl(pack.heroBanners[0].imageUrl);
    }
    setNotice({
      type: 'ok',
      text: `Đã áp dụng trọn bộ ảnh 2K (${pack.heroBanners.length} Hero + ${pack.sectionBanners.length} Dải 3D/Poster phụ) cho skin ${CAMPAIGN_THEME_SWATCHES[nextTheme].shortLabel}!`,
    });
  }

  async function handleBannerFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadingBanner(true);
    setNotice(null);
    try {
      const uploadedSlides: CampaignHeroSlideDto[] = [];
      for (const file of files.slice(0, 5)) {
        const res = await uploadAdminCampaignBanner(token, file);
        uploadedSlides.push({
          id: makeTempId('hero'),
          imageUrl: res.url,
          alt: cName || file.name.replace(/\.[^.]+$/, ''),
          isFullArt: false,
        });
      }
      setCHeroBanners((prev) => {
        const next = [...prev, ...uploadedSlides].slice(0, 5);
        if (next[0]?.imageUrl) setCBannerUrl(next[0].imageUrl);
        return next;
      });
      setNotice({
        type: 'ok',
        text: `Đã tải lên ${uploadedSlides.length} ảnh bìa Hero thành công (tối đa 5 slide).`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Tải ảnh thất bại.' });
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  }

  async function handleSectionBannerFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadingSectionBanner(true);
    setNotice(null);
    try {
      const uploadedItems: CampaignSectionBannerDto[] = [];
      for (const file of files.slice(0, 6)) {
        const res = await uploadAdminCampaignBanner(token, file);
        uploadedItems.push({
          id: makeTempId('sec'),
          placement: secPlacementDraft,
          imageUrl: res.url,
          title: '',
          subtitle: '',
          linkUrl: '#camp-deals',
          isFullArt: true,
        });
      }
      setCSectionBanners((prev) =>
        [...prev, ...uploadedItems].slice(0, 20).map((b, idx) => ({ ...b, sortOrder: idx + 1 })),
      );
      setNotice({
        type: 'ok',
        text: `Đã thêm ${uploadedItems.length} ảnh vào vị trí "${CAMPAIGN_PLACEMENT_LABELS_VI[secPlacementDraft]}".`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Tải ảnh phụ thất bại.' });
    } finally {
      setUploadingSectionBanner(false);
      e.target.value = '';
    }
  }

  function addHeroSlideFromUrl(url: string, alt?: string, replacePrimary = false) {
    const clean = url.trim();
    if (!clean) return;
    setCHeroBanners((prev) => {
      if (replacePrimary && prev.length > 0) {
        const updated = prev.map((s, idx) =>
          idx === 0 ? { ...s, imageUrl: clean, alt: alt || s.alt } : s,
        );
        setCBannerUrl(clean);
        return updated;
      }
      const next = [
        ...prev,
        { id: makeTempId('hero'), imageUrl: clean, alt: alt || cName || 'Banner MIXI', isFullArt: false },
      ].slice(0, 5);
      if (next[0]?.imageUrl) setCBannerUrl(next[0].imageUrl);
      return next;
    });
  }

  function moveHeroSlide(index: number, delta: -1 | 1) {
    setCHeroBanners((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      if (copy[0]?.imageUrl) setCBannerUrl(copy[0].imageUrl);
      return copy;
    });
  }

  function removeHeroSlide(index: number) {
    setCHeroBanners((prev) => {
      const copy = prev.filter((_, idx) => idx !== index);
      if (copy[0]?.imageUrl) setCBannerUrl(copy[0].imageUrl);
      return copy;
    });
  }

  function moveSectionBanner(index: number, delta: -1 | 1) {
    setCSectionBanners((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    });
  }

  async function handleSaveCampaign(e: FormEvent) {
    e.preventDefault();
    setSavingCampaign(true);
    setNotice(null);
    try {
      const normalizedHeroes =
        cHeroBanners.length > 0
          ? cHeroBanners
          : cBannerUrl.trim()
            ? [{ id: makeTempId('hero'), imageUrl: cBannerUrl.trim(), alt: cName, isFullArt: false }]
            : [];
      const payload = {
        name: cName,
        badgeText: cBadge,
        subtitle: cSubtitle,
        description: cDesc,
        bannerImageUrl: normalizedHeroes[0]?.imageUrl || cBannerUrl,
        heroBanners: normalizedHeroes,
        sectionBanners: cSectionBanners.map((b, idx) => ({ ...b, sortOrder: idx + 1 })),
        hasCustomVisuals: true,
        theme: cTheme,
        status: cStatus,
        isFeaturedOnHome: cFeatured,
        startsAt: new Date(cStartsAt).toISOString(),
        endsAt: new Date(cEndsAt).toISOString(),
        registrationEndsAt: new Date(cRegEndsAt).toISOString(),
        lockPriceBeforeHours: Number(cLockHours),
        flashSlots: cSlots,
        rules: {
          allowedCategories: cAllowedCats,
          minDiscountPct: Number(cMinDiscount),
          minTrustScorePct: Number(cMinTrust),
          maxPenaltyPoints: Number(cMaxPenalty),
          minStockPerItem: Number(cMinStock),
          badgeRestriction: cBadgeRule,
        },
      };
      if (editingCampaignId) {
        await updateAdminCampaign(token, editingCampaignId, payload);
        setNotice({ type: 'ok', text: `Đã cập nhật chiến dịch "${cName}" (${normalizedHeroes.length} ảnh Hero · ${cSectionBanners.length} banner phụ) & đồng bộ sang Sàn Người Mua.` });
      } else {
        await createAdminCampaign(token, payload);
        setNotice({ type: 'ok', text: `Đã tạo chiến dịch mới "${cName}" và lưu nhật ký.` });
      }
      setEditorOpen(false);
      await loadDashboard();
      onMutated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Lưu chiến dịch thất bại.' });
    } finally {
      setSavingCampaign(false);
    }
  }

  async function handleQuickCampaignToggle(
    camp: AdminCampaignRowDto,
    patch: Partial<{ status: PlatformCampaignStatus; isFeaturedOnHome: boolean }>,
    okMsg: string,
  ) {
    setBusyId(camp.id);
    setNotice(null);
    try {
      await updateAdminCampaign(token, camp.id, patch);
      setNotice({ type: 'ok', text: okMsg });
      await loadDashboard();
      onMutated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Cập nhật thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewNomination(itemId: string, status: 'APPROVED' | 'REJECTED', note?: string) {
    setBusyId(itemId);
    setNotice(null);
    try {
      await reviewAdminCampaignNomination(token, itemId, { status, reviewNote: note });
      setNotice({
        type: 'ok',
        text:
          status === 'APPROVED'
            ? 'Đã duyệt sản phẩm lên chiến dịch (áp giá giảm & khóa giá T-24h).'
            : 'Đã từ chối sản phẩm và gửi phản hồi cho Chủ Shop.',
      });
      setRejectTarget(null);
      setRejectNote('');
      await loadDashboard();
      onMutated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Không thể duyệt sản phẩm.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickAddProduct(e: FormEvent) {
    e.preventDefault();
    if (!quickCampaignId || !quickProductId || !quickPrice) return;
    setQuickAdding(true);
    setNotice(null);
    try {
      await adminQuickAddProductToCampaign(token, quickCampaignId, {
        productId: quickProductId,
        slotId: quickSlotId,
        campaignPrice: Number(quickPrice),
        quotaLimit: Number(quickQuota || 20),
      });
      setNotice({ type: 'ok', text: 'Đã gán trực tiếp sản phẩm vào chiến dịch (Trạng thái: Đã duyệt).' });
      setQuickProductId('');
      setQuickPrice('');
      await loadDashboard();
      onMutated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Gán nhanh thất bại.' });
    } finally {
      setQuickAdding(false);
    }
  }

  async function handleCreateVoucher(e: FormEvent) {
    e.preventDefault();
    setSavingVoucher(true);
    setNotice(null);
    try {
      await createAdminPlatformVoucher(token, {
        code: vCode.trim().toUpperCase(),
        title: vTitle.trim(),
        description: vDesc.trim(),
        campaignId: vCampaignId || null,
        fundingType: vFunding,
        platformSharePct: vFunding === 'PLATFORM_100' ? 100 : Number(vPlatformShare),
        discountType: vDiscountType,
        discountValue: Number(vDiscountVal),
        maxDiscount: vDiscountType === 'PERCENT' ? Number(vMaxDiscount || 0) || null : null,
        minOrderValue: Number(vMinOrder || 0),
        applicableCategories: vCats,
        totalBudgetCap: Number(vBudgetCap || 0) || null,
        usageLimit: Number(vUsageLimit || 200),
        endsAt: new Date(vEndsAt).toISOString(),
        isActive: true,
      });
      setNotice({
        type: 'ok',
        text: `Đã phát hành Voucher Toàn Sàn "${vCode.trim().toUpperCase()}" (dùng cộng dồn với Voucher Shop ở Checkout).`,
      });
      setVCode('');
      setVTitle('');
      setVDesc('');
      await loadDashboard();
      onMutated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Phát hành voucher thất bại.' });
    } finally {
      setSavingVoucher(false);
    }
  }

  async function handleToggleVoucher(voucherId: string, nextActive: boolean) {
    setBusyId(voucherId);
    setNotice(null);
    try {
      await updateAdminPlatformVoucher(token, voucherId, { isActive: nextActive });
      setNotice({
        type: 'ok',
        text: nextActive ? 'Đã kích hoạt lại Voucher Toàn Sàn.' : 'Đã tạm ngưng Voucher Toàn Sàn.',
      });
      await loadDashboard();
      onMutated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Cập nhật voucher thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  const filteredNominations = useMemo(() => {
    const list = dashboard?.nominations ?? [];
    return list.filter((n) => {
      if (nomStatusFilter !== 'ALL' && n.status !== nomStatusFilter) return false;
      if (nomCampaignFilter !== 'ALL' && n.campaignId !== nomCampaignFilter) return false;
      return true;
    });
  }, [dashboard, nomStatusFilter, nomCampaignFilter]);

  const selectedQuickProduct = useMemo(
    () => quickProducts.find((p) => p.id === quickProductId) ?? null,
    [quickProducts, quickProductId],
  );

  if (loading && !dashboard) {
    return (
      <div className="adm-card">
        <div className="adm-muted">Đang tải Trung tâm Chiến dịch Sàn &amp; Kho Voucher...</div>
      </div>
    );
  }

  const summary = dashboard?.summary;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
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

      {/* Executive Campaign ROI KPIs */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">
            <Megaphone size={15} weight="duotone" color="#2563eb" />
            <span>Chiến dịch đang diễn ra</span>
          </div>
          <div className="adm-kpi-val is-plum">{summary?.liveCampaignsCount ?? 0}</div>
          <div className="adm-kpi-sub">
            Tổng {dashboard?.campaigns.length ?? 0} chiến dịch · {summary?.approvedDealsCount ?? 0} ưu đãi đã duyệt
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">
            <Clock size={15} weight="duotone" color="#d97706" />
            <span>SP Shop chờ Admin duyệt</span>
          </div>
          <div className="adm-kpi-val" style={{ color: (summary?.pendingNominationsCount ?? 0) > 0 ? '#b45309' : undefined }}>
            {summary?.pendingNominationsCount ?? 0}
          </div>
          <div className="adm-kpi-sub">Lọc tự động qua độ tin cậy &amp; điểm phạt</div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">
            <Flame size={15} weight="duotone" color="#2563eb" />
            <span>GMV Chiến dịch &amp; Suất bán</span>
          </div>
          <div className="adm-kpi-val">{formatVnd(summary?.totalCampaignGmv ?? 0)}</div>
          <div className="adm-kpi-sub">Đã bán {summary?.totalSoldUnits ?? 0} suất Flash Sale / Mega Deal</div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">
            <Ticket size={15} weight="duotone" color="#047857" />
            <span>Ngân sách Trợ giá Sàn đã chi</span>
          </div>
          <div className="adm-kpi-val">{formatVnd(summary?.totalPlatformSubsidySpent ?? 0)}</div>
          <div className="adm-kpi-sub">
            {summary?.activePlatformVouchersCount ?? 0} mã Sàn/Co-Fund đang mở cộng dồn
          </div>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="adm-subtabs" role="tablist">
          <button
            type="button"
            className={`adm-subtab ${subTab === 'campaigns' ? 'is-active' : ''}`}
            onClick={() => setSubTab('campaigns')}
          >
            Chiến dịch Sàn ({dashboard?.campaigns.length ?? 0})
          </button>
          <button
            type="button"
            className={`adm-subtab ${subTab === 'nominations' ? 'is-active' : ''}`}
            onClick={() => setSubTab('nominations')}
          >
            Duyệt SP Đăng ký ({summary?.pendingNominationsCount ?? 0} chờ)
          </button>
          <button
            type="button"
            className={`adm-subtab ${subTab === 'platform_vouchers' ? 'is-active' : ''}`}
            onClick={() => setSubTab('platform_vouchers')}
          >
            Voucher Toàn Sàn &amp; Co-Fund ({dashboard?.platformVouchers.length ?? 0})
          </button>
          <button
            type="button"
            className={`adm-subtab ${subTab === 'shop_vouchers' ? 'is-active' : ''}`}
            onClick={() => setSubTab('shop_vouchers')}
          >
            Voucher của Shop ({dashboard?.shopVouchers.length ?? 0})
          </button>
          <button
            type="button"
            className={`adm-subtab ${subTab === 'top_slogan' ? 'is-active' : ''}`}
            onClick={() => setSubTab('top_slogan')}
          >
            <Megaphone size={14} weight="bold" style={{ marginRight: 5, verticalAlign: '-2px' }} />
            Slogan Chạy Chữ
          </button>
          <button
            type="button"
            className={`adm-subtab ${subTab === 'ui_theme_pack' ? 'is-active' : ''}`}
            onClick={() => setSubTab('ui_theme_pack')}
          >
            <Sparkle size={14} weight="fill" style={{ marginRight: 5, verticalAlign: '-2px' }} />
            Giao diện &amp; Icon Mùa
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => void loadDashboard()}>
            <ArrowClockwise size={14} /> Làm mới
          </button>
          {subTab === 'campaigns' && (
            <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={openNewCampaignEditor}>
              <Plus size={14} weight="bold" /> Tạo Chiến dịch mới
            </button>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: PLATFORM CAMPAIGNS & VISUAL EDITOR                       */}
      {/* =================================================================== */}
      {subTab === 'campaigns' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {editorOpen && (
            <form className="adm-card adm-camp-editor" onSubmit={(e) => void handleSaveCampaign(e)}>
              <div className="adm-card-head">
                <div>
                  <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkle size={18} weight="duotone" color="#2563eb" />
                    <span>{editingCampaignId ? 'Chỉnh sửa Chiến dịch Sàn' : 'Tạo Chiến dịch Sàn mới'}</span>
                  </h3>
                  <div className="adm-muted" style={{ fontSize: 12, marginTop: 2 }}>
                    Cấu hình ảnh bìa, giao diện trang sự kiện, 3 khung giờ săn sale &amp; điều kiện lọc sản phẩm tự động.
                  </div>
                </div>
                <button type="button" className="adm-btn adm-btn-sm" onClick={() => setEditorOpen(false)}>
                  <X size={14} /> Đóng form
                </button>
              </div>

              {/* Live Visual Mini Wireframe Preview */}
              <div className="adm-camp-preview-stack">
                <div className={`adm-camp-live-preview ${themePreviewClass(cTheme)}`}>
                  {(cHeroBanners[0]?.imageUrl || cBannerUrl) && (
                    <img
                      src={cHeroBanners[0]?.imageUrl || cBannerUrl}
                      alt="Banner chiến dịch"
                      className="adm-camp-live-bg"
                    />
                  )}
                  <div className="adm-camp-live-scrim" />
                  <div className="adm-camp-live-content">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="adm-camp-live-pill">{cBadge || 'SIÊU HỘI MIXI'}</span>
                      <span className="adm-camp-live-meta">
                        <ShieldCheck size={13} weight="fill" /> AI ≥ {cMinTrust}% · Khóa giá T-{cLockHours}h · {cHeroBanners.length || 1} ảnh Hero · {cSectionBanners.length} banner xen kẽ
                      </span>
                    </div>
                    <h4>{cName || 'Tên chiến dịch sẽ hiển thị ở đây'}</h4>
                    <p>{cSubtitle || 'Mô tả ngắn chiến dịch đồng bộ trực tiếp ra Trang chủ & Trang đích.'}</p>
                  </div>
                </div>
                {cSectionBanners.length > 0 && (
                  <div className="adm-camp-mini-strip" aria-label="Xem nhanh các banner xen kẽ">
                    {cSectionBanners.slice(0, 6).map((sb) => (
                      <div key={sb.id} className="adm-camp-mini-chip">
                        <img src={sb.imageUrl} alt="" />
                        <div>
                          <strong>{CAMPAIGN_PLACEMENT_LABELS_VI[sb.placement]}</strong>
                          <span>{sb.title || (sb.isFullArt ? 'Ảnh Full-Art' : 'Tiêu đề tự động')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6-Skin Visual Picker + 1-Click Auto Visual Pack */}
              <div className="adm-camp-section">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div className="adm-camp-section-title">
                    <Sparkle size={16} weight="fill" color="#2563eb" />
                    <span>1. Chọn Skin Trang Đích 2026 (6 chủ đề Tiki / Shopee / Midnight / Noel)</span>
                  </div>
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm"
                    onClick={() => applyThemeVisualPack(cTheme)}
                  >
                    <MagicWand size={14} weight="bold" />
                    <span>Áp trọn bộ ảnh mẫu 2K cho Skin đang chọn</span>
                  </button>
                </div>

                <div className="adm-skin-grid">
                  {(Object.keys(CAMPAIGN_THEME_LABELS_VI) as PlatformCampaignTheme[]).map((skinKey) => {
                    const sw = CAMPAIGN_THEME_SWATCHES[skinKey];
                    const selected = cTheme === skinKey;
                    return (
                      <button
                        key={skinKey}
                        type="button"
                        className={`adm-skin-card ${selected ? 'is-selected' : ''}`}
                        onClick={() => setCTheme(skinKey)}
                      >
                        <span className="adm-skin-swatch" style={{ background: sw.bg }}>
                          <i style={{ background: sw.accent }} />
                        </span>
                        <div className="adm-skin-meta">
                          <strong>{sw.shortLabel}</strong>
                          <span>{CAMPAIGN_THEME_LABELS_VI[skinKey]}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 2: MULTI-SLIDE HERO CAROUSEL BUILDER */}
              <div className="adm-camp-section">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div className="adm-camp-section-title">
                    <Image size={16} weight="duotone" color="#2563eb" />
                    <span>2. Slide Ảnh Bìa Chính — Hero Carousel ({cHeroBanners.length}/5 ảnh)</span>
                  </div>
                  <label className="adm-btn adm-btn-primary adm-btn-sm" style={{ cursor: 'pointer' }}>
                    <UploadSimple size={14} weight="bold" />
                    <span>{uploadingBanner ? 'Đang tải lên...' : 'Tải 1 hoặc nhiều ảnh từ máy'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: 'none' }}
                      disabled={uploadingBanner}
                      onChange={(e) => void handleBannerFileChange(e)}
                    />
                  </label>
                </div>

                {cHeroBanners.length > 0 && (
                  <div className="adm-multi-list">
                    {cHeroBanners.map((slide, idx) => (
                      <div key={slide.id} className="adm-multi-row">
                        <div className="adm-multi-thumb">
                          <img src={slide.imageUrl} alt={slide.alt || `Slide ${idx + 1}`} />
                          <span>Slide {idx + 1}</span>
                        </div>
                        <div className="adm-multi-fields">
                          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 8 }}>
                            <input
                              className="adm-input"
                              value={slide.imageUrl}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCHeroBanners((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, imageUrl: val } : s)),
                                );
                                if (idx === 0) setCBannerUrl(val);
                              }}
                              placeholder="URL ảnh bìa..."
                            />
                            <input
                              className="adm-input"
                              value={slide.linkUrl ?? ''}
                              onChange={(e) =>
                                setCHeroBanners((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, linkUrl: e.target.value } : s)),
                                )
                              }
                              placeholder="Link khi bấm (VD: #camp-vouchers)"
                            />
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 650, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(slide.isFullArt)}
                                onChange={(e) =>
                                  setCHeroBanners((prev) =>
                                    prev.map((s, i) => (i === idx ? { ...s, isFullArt: e.target.checked } : s)),
                                  )
                                }
                              />
                              <span>Poster Full-Art (không phủ chữ H1 lên ảnh)</span>
                            </label>
                            <div style={{ display: 'inline-flex', gap: 4 }}>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={idx === 0}
                                title="Đưa lên trước"
                                onClick={() => moveHeroSlide(idx, -1)}
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={idx === cHeroBanners.length - 1}
                                title="Đưa xuống sau"
                                onClick={() => moveHeroSlide(idx, 1)}
                              >
                                <ArrowDown size={13} />
                              </button>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={cHeroBanners.length <= 1}
                                title="Xóa slide"
                                onClick={() => removeHeroSlide(idx)}
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick-add Hero URL */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
                  <input
                    className="adm-input"
                    value={heroUrlDraft}
                    onChange={(e) => setHeroUrlDraft(e.target.value)}
                    placeholder="Dán URL ảnh mới để thêm làm Slide Hero (VD: https://... hoặc /campaigns/meta26/...)"
                  />
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm"
                    disabled={!heroUrlDraft.trim() || cHeroBanners.length >= 5}
                    onClick={() => {
                      addHeroSlideFromUrl(heroUrlDraft);
                      setHeroUrlDraft('');
                    }}
                  >
                    <Plus size={14} weight="bold" /> Thêm vào Slide
                  </button>
                </div>

                {/* Curated 2K Hero Presets */}
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-muted)', marginTop: 4 }}>
                  Thư viện Ảnh Bìa MIXI 2026 (bấm để thêm vào Slide Carousel · tối đa 5 ảnh):
                </div>
                <div className="adm-banner-gallery">
                  {(dashboard?.curatedBanners ?? []).map((preset) => {
                    const inSlides = cHeroBanners.some((s) => s.imageUrl === preset.imageUrl);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`adm-banner-preset ${inSlides ? 'is-selected' : ''}`}
                        onClick={() => {
                          if (inSlides) {
                            addHeroSlideFromUrl(preset.imageUrl, preset.label, true);
                          } else if (cHeroBanners.length < 5) {
                            addHeroSlideFromUrl(preset.imageUrl, preset.label, false);
                          } else {
                            addHeroSlideFromUrl(preset.imageUrl, preset.label, true);
                          }
                        }}
                      >
                        <img src={preset.imageUrl} alt={preset.label} />
                        <div className="adm-banner-preset-cap">
                          <strong>{inSlides ? '✓ ' : '+ '}{preset.label}</strong>
                          <span>{preset.subtitle}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 3: MULTI-IMAGE SECTION RIBBONS & PROMO BANNERS BUILDER */}
              <div className="adm-camp-section">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div className="adm-camp-section-title">
                    <Images size={16} weight="duotone" color="#2563eb" />
                    <span>3. Kho Ảnh &amp; Banner Xen Kẽ trên Trang Chiến Dịch ({cSectionBanners.length} khối ảnh)</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <select
                      className="adm-select"
                      style={{ width: 225 }}
                      value={secPlacementDraft}
                      onChange={(e) => setSecPlacementDraft(e.target.value as CampaignBannerPlacement)}
                    >
                      {(Object.keys(CAMPAIGN_PLACEMENT_LABELS_VI) as CampaignBannerPlacement[]).map((pl) => (
                        <option key={pl} value={pl}>{CAMPAIGN_PLACEMENT_LABELS_VI[pl]}</option>
                      ))}
                    </select>
                    <label className="adm-btn adm-btn-sm" style={{ cursor: 'pointer' }}>
                      <UploadSimple size={14} weight="bold" />
                      <span>{uploadingSectionBanner ? 'Đang tải...' : 'Tải ảnh vào vị trí này'}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: 'none' }}
                        disabled={uploadingSectionBanner}
                        onChange={(e) => void handleSectionBannerFileChange(e)}
                      />
                    </label>
                  </div>
                </div>

                {/* Quick-add custom section URL */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
                  <input
                    className="adm-input"
                    value={secUrlDraft}
                    onChange={(e) => setSecUrlDraft(e.target.value)}
                    placeholder="Dán URL ảnh Ribbon 3D hoặc Poster phụ để chèn vào vị trí đang chọn..."
                  />
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm"
                    disabled={!secUrlDraft.trim()}
                    onClick={() => {
                      const clean = secUrlDraft.trim();
                      if (!clean) return;
                      setCSectionBanners((prev) => [
                        ...prev,
                        {
                          id: makeTempId('sec'),
                          placement: secPlacementDraft,
                          imageUrl: clean,
                          title: '',
                          subtitle: '',
                          linkUrl: '#camp-deals',
                          isFullArt: true,
                          sortOrder: prev.length + 1,
                        },
                      ]);
                      setSecUrlDraft('');
                    }}
                  >
                    <Plus size={14} weight="bold" /> Chèn ảnh
                  </button>
                </div>

                {/* Curated 3D Ribbon & Promo Presets */}
                {(() => {
                  const visualPresets =
                    dashboard?.curatedSectionVisuals && dashboard.curatedSectionVisuals.length > 0
                      ? dashboard.curatedSectionVisuals
                      : FALLBACK_CURATED_SECTION_VISUALS;
                  return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-muted)' }}>
                        Chèn nhanh 1-click Dải Tiêu Đề 3D &amp; Poster Mẫu 2K:
                      </span>
                      <div style={{ display: 'inline-flex', gap: 5 }}>
                        {(['ALL', 'RIBBON', 'PROMO'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            className={`adm-btn adm-btn-sm ${secPresetTab === tab ? 'adm-btn-primary' : ''}`}
                            onClick={() => setSecPresetTab(tab)}
                          >
                            {tab === 'ALL' ? 'Tất cả' : tab === 'RIBBON' ? 'Dải tiêu đề 3D' : 'Poster & Lưới phụ'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="adm-banner-gallery">
                      {visualPresets
                        .filter((item) => secPresetTab === 'ALL' || item.category === secPresetTab)
                        .map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className="adm-banner-preset"
                            onClick={() => {
                              setCSectionBanners((prev) => [
                                ...prev,
                                {
                                  id: makeTempId('sec'),
                                  placement: preset.defaultPlacement,
                                  imageUrl: preset.imageUrl,
                                  title: preset.defaultTitle,
                                  subtitle: preset.subtitle,
                                  linkUrl: preset.category === 'PROMO' ? '#camp-deals' : '',
                                  isFullArt: false,
                                  sortOrder: prev.length + 1,
                                },
                              ]);
                            }}
                          >
                            <img
                              src={preset.imageUrl}
                              alt={preset.label}
                              style={preset.category === 'RIBBON' ? { objectFit: 'contain', background: '#0f172a', padding: 6 } : undefined}
                            />
                            <div className="adm-banner-preset-cap">
                              <strong>+ {preset.label}</strong>
                              <span>{CAMPAIGN_PLACEMENT_LABELS_VI[preset.defaultPlacement]}</span>
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>
                  );
                })()}

                {/* Configured Section Banners List */}
                {cSectionBanners.length > 0 ? (
                  <div className="adm-multi-list">
                    {cSectionBanners.map((sb, idx) => (
                      <div key={sb.id} className="adm-multi-row">
                        <div className="adm-multi-thumb">
                          <img
                            src={sb.imageUrl}
                            alt={sb.title || 'Banner phụ'}
                            style={sb.placement.endsWith('_HEADER') ? { objectFit: 'contain', background: '#0f172a', padding: 4 } : undefined}
                          />
                          <span>#{idx + 1}</span>
                        </div>
                        <div className="adm-multi-fields">
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 8 }}>
                            <select
                              className="adm-select"
                              value={sb.placement}
                              onChange={(e) =>
                                setCSectionBanners((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, placement: e.target.value as CampaignBannerPlacement } : item,
                                  ),
                                )
                              }
                            >
                              {(Object.keys(CAMPAIGN_PLACEMENT_LABELS_VI) as CampaignBannerPlacement[]).map((pl) => (
                                <option key={pl} value={pl}>{CAMPAIGN_PLACEMENT_LABELS_VI[pl]}</option>
                              ))}
                            </select>
                            <input
                              className="adm-input"
                              value={sb.title ?? ''}
                              onChange={(e) =>
                                setCSectionBanners((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)),
                                )
                              }
                              placeholder="Tiêu đề phủ trên ảnh (để trống nếu là ảnh Full-Art)"
                            />
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: 8 }}>
                            <input
                              className="adm-input"
                              value={sb.subtitle ?? ''}
                              onChange={(e) =>
                                setCSectionBanners((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, subtitle: e.target.value } : item)),
                                )
                              }
                              placeholder="Mô tả phụ (tùy chọn)"
                            />
                            <input
                              className="adm-input"
                              value={sb.linkUrl ?? ''}
                              onChange={(e) =>
                                setCSectionBanners((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, linkUrl: e.target.value } : item)),
                                )
                              }
                              placeholder="Link đích khi bấm (VD: #camp-flash, /products/...)"
                            />
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 650, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(sb.isFullArt)}
                                onChange={(e) =>
                                  setCSectionBanners((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, isFullArt: e.target.checked } : item)),
                                  )
                                }
                              />
                              <span>Ảnh đã có chữ sẵn (Full-Art, không phủ chữ)</span>
                            </label>
                            <div style={{ display: 'inline-flex', gap: 4 }}>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={idx === 0}
                                title="Đưa lên"
                                onClick={() => moveSectionBanner(idx, -1)}
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={idx === cSectionBanners.length - 1}
                                title="Đưa xuống"
                                onClick={() => moveSectionBanner(idx, 1)}
                              >
                                <ArrowDown size={13} />
                              </button>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                title="Xóa banner"
                                onClick={() =>
                                  setCSectionBanners((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="adm-muted" style={{ fontSize: 12.5, padding: '8px 0' }}>
                    Chưa có ảnh xen kẽ nào — trang đích sẽ dùng Dải tiêu đề 3D CSS tự động theo Skin. Bấm nút <strong>&ldquo;Áp trọn bộ ảnh mẫu 2K&rdquo;</strong> ở trên hoặc chọn ảnh để thêm!
                  </div>
                )}
              </div>

              {/* Core Info & Skin */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div>
                  <label className="adm-field-label">Tên chiến dịch *</label>
                  <input className="adm-input" value={cName} onChange={(e) => setCName(e.target.value)} required placeholder="VD: Siêu Hội 12.12 — Thời trang & Mỹ phẩm" />
                </div>
                <div>
                  <label className="adm-field-label">Nhãn Badge</label>
                  <input className="adm-input" value={cBadge} onChange={(e) => setCBadge(e.target.value)} placeholder="SIÊU HỘI 12.12" />
                </div>
                <div>
                  <label className="adm-field-label">Skin Trang Đích (/campaigns/slug)</label>
                  <select className="adm-select" value={cTheme} onChange={(e) => setCTheme(e.target.value as PlatformCampaignTheme)}>
                    {(Object.keys(CAMPAIGN_THEME_LABELS_VI) as PlatformCampaignTheme[]).map((t) => (
                      <option key={t} value={t}>{CAMPAIGN_THEME_LABELS_VI[t]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="adm-field-label">Trạng thái vòng đời</label>
                  <select className="adm-select" value={cStatus} onChange={(e) => setCStatus(e.target.value as PlatformCampaignStatus)}>
                    {(Object.keys(CAMPAIGN_STATUS_LABELS_VI) as PlatformCampaignStatus[]).map((s) => (
                      <option key={s} value={s}>{CAMPAIGN_STATUS_LABELS_VI[s]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="adm-field-label">Mô tả ngắn trên Banner</label>
                  <input className="adm-input" value={cSubtitle} onChange={(e) => setCSubtitle(e.target.value)} />
                </div>
                <div>
                  <label className="adm-field-label">Thể lệ / Giới thiệu chi tiết</label>
                  <input className="adm-input" value={cDesc} onChange={(e) => setCDesc(e.target.value)} />
                </div>
              </div>

              {/* Schedule & T-24h Lock */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
                <div>
                  <label className="adm-field-label">Bắt đầu chạy</label>
                  <input type="datetime-local" className="adm-input" value={cStartsAt} onChange={(e) => setCStartsAt(e.target.value)} required />
                </div>
                <div>
                  <label className="adm-field-label">Kết thúc chiến dịch</label>
                  <input type="datetime-local" className="adm-input" value={cEndsAt} onChange={(e) => setCEndsAt(e.target.value)} required />
                </div>
                <div>
                  <label className="adm-field-label">Hạn chót Shop nộp SP</label>
                  <input type="datetime-local" className="adm-input" value={cRegEndsAt} onChange={(e) => setCRegEndsAt(e.target.value)} required />
                </div>
                <div>
                  <label className="adm-field-label">Khóa sửa giá trước giờ chạy (giờ)</label>
                  <input type="number" min={0} max={168} className="adm-input" value={cLockHours} onChange={(e) => setCLockHours(Number(e.target.value))} />
                </div>
              </div>

              {/* Flash Sale Slots */}
              <div className="adm-camp-section">
                <div className="adm-camp-section-title">
                  <Lightning size={16} weight="duotone" color="#2563eb" />
                  <span>4. Khung giờ Flash Sale trong chiến dịch</span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {cSlots.map((slot, idx) => (
                    <label
                      key={slot.slotId}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--adm-line)',
                        background: slot.enabled ? '#f8e8ef' : '#faf9fb',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) =>
                          setCSlots((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, enabled: e.target.checked } : s)),
                          )
                        }
                      />
                      <span>{slot.label} ({slot.startHour}h–{slot.endHour}h)</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Eligibility Rules */}
              <div className="adm-camp-section">
                <div className="adm-camp-section-title">
                  <ShieldCheck size={16} weight="duotone" color="#2563eb" />
                  <span>5. Điều kiện lọc tự động (Trợ lý AI MIXI)</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
                  <div>
                    <label className="adm-field-label">Giảm giá tối thiểu (%)</label>
                    <input type="number" min={5} max={80} className="adm-input" value={cMinDiscount} onChange={(e) => setCMinDiscount(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="adm-field-label">Độ tin cậy tối thiểu (%)</label>
                    <input type="number" min={0} max={100} className="adm-input" value={cMinTrust} onChange={(e) => setCMinTrust(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="adm-field-label">Điểm phạt Shop tối đa</label>
                    <input type="number" min={0} max={50} className="adm-input" value={cMaxPenalty} onChange={(e) => setCMaxPenalty(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="adm-field-label">Tồn kho tối thiểu / SP</label>
                    <input type="number" min={1} max={1000} className="adm-input" value={cMinStock} onChange={(e) => setCMinStock(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="adm-field-label">Hạng gian hàng</label>
                    <select className="adm-select" value={cBadgeRule} onChange={(e) => setCBadgeRule(e.target.value as 'ALL' | 'MALL_ONLY' | 'PREFERRED_OR_MALL')}>
                      <option value="ALL">Mọi gian hàng hoạt động</option>
                      <option value="PREFERRED_OR_MALL">Yêu thích &amp; Shop Mall</option>
                      <option value="MALL_ONLY">Chỉ Shop Mall</option>
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-muted)' }}>Ngành hàng áp dụng (bỏ trống = toàn sàn):</span>
                  {CATEGORY_OPTIONS.map((opt) => {
                    const checked = cAllowedCats.includes(opt.value);
                    return (
                      <label key={opt.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setCAllowedCats((prev) =>
                              e.target.checked
                                ? [...prev, opt.value]
                                : prev.filter((c) => c !== opt.value),
                            )
                          }
                        />
                        {opt.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: '#2563eb', cursor: 'pointer' }}>
                  <input type="checkbox" checked={cFeatured} onChange={(e) => setCFeatured(e.target.checked)} />
                  <span>Ghim làm Chiến dịch nổi bật trên Trang chủ Buyer (/)</span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="adm-btn" onClick={() => setEditorOpen(false)}>Hủy</button>
                  <button type="submit" className="adm-btn adm-btn-primary" disabled={savingCampaign}>
                    {savingCampaign ? 'Đang lưu...' : editingCampaignId ? 'Lưu cập nhật Chiến dịch' : 'Khởi tạo Chiến dịch'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Campaign Cards List */}
          <div className="adm-camp-grid">
            {(dashboard?.campaigns ?? []).map((camp) => (
              <article key={camp.id} className="adm-camp-card">
                <div className={`adm-camp-card-media ${themePreviewClass(camp.theme)}`}>
                  {camp.bannerImageUrl && <img src={camp.bannerImageUrl} alt={camp.name} />}
                  <div className="adm-camp-card-scrim" />
                  <div className="adm-camp-card-topbadges">
                    <span className={`adm-pill ${camp.status === 'LIVE' ? 'is-plum' : camp.status === 'REGISTRATION_OPEN' ? 'is-ok' : 'is-warn'}`}>
                      {CAMPAIGN_STATUS_LABELS_VI[camp.status]}
                    </span>
                    {camp.isFeaturedOnHome && (
                      <span className="adm-pill" style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fde68a' }}>
                        <Star size={11} weight="fill" /> Ghim Trang chủ
                      </span>
                    )}
                  </div>
                  <div className="adm-camp-card-headline">
                    <span className="adm-camp-card-badge">{camp.badgeText}</span>
                    <h4>{camp.name}</h4>
                  </div>
                </div>

                <div className="adm-camp-card-body">
                  <div style={{ fontSize: 12.5, color: 'var(--adm-muted)' }}>{camp.subtitle || camp.description}</div>

                  <div className="adm-camp-meta-pills">
                    <span className="adm-pill">Skin: {CAMPAIGN_THEME_SWATCHES[camp.theme]?.shortLabel ?? camp.theme}</span>
                    <span className="adm-pill">
                      <Images size={12} weight="duotone" /> {camp.heroBanners?.length ?? 1} Hero · {camp.sectionBanners?.length ?? 0} Banner phụ
                    </span>
                    <span className="adm-pill">
                      <ShieldCheck size={12} weight="fill" /> AI ≥ {camp.rules.minTrustScorePct}%
                    </span>
                    <span className="adm-pill">Giảm ≥ {camp.rules.minDiscountPct}%</span>
                    <span className="adm-pill">
                      <Lock size={12} /> Khóa giá T-{camp.lockPriceBeforeHours}h
                    </span>
                  </div>

                  <div className="adm-camp-roi-row">
                    <div>
                      <span>SP đã duyệt / Chờ</span>
                      <strong>
                        {camp.metrics.approvedItemsCount} /{' '}
                        <em style={{ color: camp.metrics.pendingItemsCount > 0 ? '#b45309' : 'var(--adm-muted)', fontStyle: 'normal' }}>
                          {camp.metrics.pendingItemsCount}
                        </em>
                      </strong>
                    </div>
                    <div>
                      <span>Suất đã bán</span>
                      <strong>{camp.metrics.totalSoldUnits} / {camp.metrics.totalQuota}</strong>
                    </div>
                    <div>
                      <span>GMV Chiến dịch</span>
                      <strong style={{ color: '#2563eb' }}>{formatVnd(camp.metrics.campaignGmv)}</strong>
                    </div>
                  </div>

                  <div style={{ fontSize: 11.5, color: 'var(--adm-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <span>Chạy: {formatShortDate(camp.startsAt)} → {formatShortDate(camp.endsAt)}</span>
                    <span>Khung giờ: {camp.flashSlots.filter((s) => s.enabled).map((s) => s.slotId).join(' · ') || 'Toàn ngày'}</span>
                  </div>

                  <div className="adm-camp-actions">
                    <button type="button" className="adm-btn adm-btn-sm" onClick={() => openEditCampaign(camp)}>
                      Chỉnh sửa
                    </button>
                    {camp.status !== 'LIVE' ? (
                      <button
                        type="button"
                        className="adm-btn adm-btn-primary adm-btn-sm"
                        disabled={busyId === camp.id}
                        onClick={() =>
                          void handleQuickCampaignToggle(
                            camp,
                            { status: 'LIVE' },
                            `Đã bật phát LIVE chiến dịch "${camp.name}".`,
                          )
                        }
                      >
                        <Play size={13} weight="fill" /> Phát LIVE
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        disabled={busyId === camp.id}
                        onClick={() =>
                          void handleQuickCampaignToggle(
                            camp,
                            { status: 'PAUSED' },
                            `Đã tạm dừng chiến dịch "${camp.name}".`,
                          )
                        }
                      >
                        <Pause size={13} weight="fill" /> Tạm dừng
                      </button>
                    )}
                    {!camp.isFeaturedOnHome && camp.status !== 'ENDED' && (
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        disabled={busyId === camp.id}
                        onClick={() =>
                          void handleQuickCampaignToggle(
                            camp,
                            { isFeaturedOnHome: true },
                            `Đã ghim "${camp.name}" lên đầu Trang chủ Buyer (/).`,
                          )
                        }
                      >
                        <Star size={13} /> Ghim Trang chủ
                      </button>
                    )}
                    {camp.status !== 'DRAFT' && (
                      <Link to={`/campaigns/${camp.slug}`} className="adm-btn adm-btn-sm" target="_blank" rel="noreferrer">
                        <ArrowSquareOut size={13} /> Trang Đích
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: NOMINATION APPROVAL QUEUE + QUICK CURATION               */}
      {/* =================================================================== */}
      {subTab === 'nominations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Quick-add bar for Admin */}
          <form className="adm-card" onSubmit={(e) => void handleQuickAddProduct(e)} style={{ gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5 }}>
              <Lightning size={16} weight="fill" color="#2563eb" />
              <span>Gán nhanh sản phẩm trực tiếp vào Chiến dịch (Duyệt tức thì)</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(170px, 1fr) minmax(220px, 1.5fr) 130px 130px 90px auto', gap: 8, alignItems: 'end' }}>
              <div>
                <label className="adm-field-label">Chiến dịch</label>
                <select className="adm-select" value={quickCampaignId} onChange={(e) => setQuickCampaignId(e.target.value)} required>
                  {(dashboard?.campaigns ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="adm-field-label">Sản phẩm đang bán</label>
                <select
                  className="adm-select"
                  value={quickProductId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setQuickProductId(pid);
                    const found = quickProducts.find((p) => p.id === pid);
                    if (found) setQuickPrice(String(Math.round(found.minPrice * 0.8)));
                  }}
                  required
                >
                  <option value="">-- Chọn sản phẩm --</option>
                  {quickProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.shopName} · {formatVnd(p.minPrice)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="adm-field-label">Khung giờ</label>
                <select className="adm-select" value={quickSlotId} onChange={(e) => setQuickSlotId(e.target.value)}>
                  <option value="ALL_DAY">Toàn chiến dịch</option>
                  <option value="00:00">00:00 · Đêm</option>
                  <option value="12:00">12:00 · Trưa</option>
                  <option value="20:00">20:00 · Tối</option>
                </select>
              </div>
              <div>
                <label className="adm-field-label">
                  Giá Deal {selectedQuickProduct ? `(gốc ${formatVnd(selectedQuickProduct.minPrice)})` : '(₫)'}
                </label>
                <input
                  type="number"
                  min={1000}
                  className="adm-input"
                  value={quickPrice}
                  onChange={(e) => setQuickPrice(e.target.value)}
                  placeholder="VD: 199000"
                  required
                />
              </div>
              <div>
                <label className="adm-field-label">Suất</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="adm-input"
                  value={quickQuota}
                  onChange={(e) => setQuickQuota(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="adm-btn adm-btn-primary" disabled={quickAdding || !quickProductId}>
                <Plus size={14} weight="bold" /> {quickAdding ? 'Đang gán...' : 'Gán Deal'}
              </button>
            </div>
          </form>

          {/* Approval Table */}
          <div className="adm-card" style={{ gap: 12 }}>
            <div className="adm-toolbar">
              <div className="adm-toolbar-filters">
                {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`adm-btn adm-btn-sm ${nomStatusFilter === st ? 'adm-btn-primary' : ''}`}
                    onClick={() => setNomStatusFilter(st)}
                  >
                    {st === 'ALL' ? 'Tất cả' : CAMPAIGN_ITEM_STATUS_LABELS_VI[st]}
                  </button>
                ))}
              </div>
              <select
                className="adm-select"
                style={{ width: 250 }}
                value={nomCampaignFilter}
                onChange={(e) => setNomCampaignFilter(e.target.value)}
              >
                <option value="ALL">Mọi chiến dịch</option>
                {(dashboard?.campaigns ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="adm-table-wrap">
              <table className="adm-data-table">
                <thead>
                  <tr>
                    <th>Sản phẩm &amp; Gian hàng</th>
                    <th>Chiến dịch / Khung giờ</th>
                    <th>Giá gốc → Giá Deal</th>
                    <th>Kiểm duyệt tự động</th>
                    <th>Suất bán</th>
                    <th>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Duyệt 1-Click</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNominations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="adm-muted" style={{ textAlign: 'center', padding: 28 }}>
                        Không có hồ sơ sản phẩm đăng ký nào trong bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredNominations.map((n) => (
                      <tr key={n.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {n.productImage && (
                              <img
                                src={n.productImage}
                                alt=""
                                style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--adm-line)', flex: 'none' }}
                              />
                            )}
                            <div>
                              <div style={{ fontWeight: 700, fontSize: 13 }}>{n.productName}</div>
                              <div className="adm-muted" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 5 }}>
                                {n.shopBadge === 'MALL' && <span className="adm-badge-mall">Mall</span>}
                                {n.shopBadge === 'PREFERRED' && <span className="adm-badge-pref">Yêu thích</span>}
                                <span>{n.shopName}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{n.campaignName}</div>
                          <span className="adm-pill" style={{ marginTop: 4 }}>
                            {n.slotId === 'ALL_DAY' ? 'Deal toàn chiến dịch' : `Flash Sale ${n.slotId}`}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: 12, textDecoration: 'line-through', color: 'var(--adm-muted)' }}>
                            {formatVnd(n.originalPrice)}
                          </div>
                          <div style={{ fontWeight: 800, color: '#2563eb' }}>
                            {formatVnd(n.campaignPrice)}{' '}
                            <span className="adm-pill is-plum" style={{ marginLeft: 4 }}>-{n.discountPct}%</span>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12 }}>
                            <span className={`adm-pill ${n.eligibilitySnapshot.trustScorePct >= 75 ? 'is-ok' : 'is-err'}`}>
                              <ShieldCheck size={12} weight="fill" /> Độ tin cậy {n.eligibilitySnapshot.trustScorePct}%
                            </span>
                            <span className="adm-muted" style={{ fontSize: 11 }}>
                              Điểm phạt shop: {n.eligibilitySnapshot.penaltyPoints}
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>{n.soldCount}</strong> / {n.quotaLimit}
                        </td>
                        <td>
                          <span className={`adm-pill ${n.status === 'APPROVED' ? 'is-ok' : n.status === 'PENDING' ? 'is-warn' : 'is-err'}`}>
                            {CAMPAIGN_ITEM_STATUS_LABELS_VI[n.status]}
                          </span>
                          {n.reviewNote && (
                            <div className="adm-muted" style={{ fontSize: 11, marginTop: 3, maxWidth: 160 }}>
                              {n.reviewNote}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {n.status !== 'APPROVED' && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-primary adm-btn-sm"
                                disabled={busyId === n.id}
                                onClick={() => void handleReviewNomination(n.id, 'APPROVED', 'Đạt chuẩn AI & mức giảm chiến dịch')}
                              >
                                <CheckCircle size={13} weight="fill" /> Duyệt
                              </button>
                            )}
                            {n.status !== 'REJECTED' && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={busyId === n.id}
                                onClick={() => {
                                  setRejectTarget({ id: n.id, productName: n.productName });
                                  setRejectNote('Mức giảm chưa cạnh tranh hoặc cần bổ sung tồn kho');
                                }}
                              >
                                <XCircle size={13} /> Từ chối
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
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: PLATFORM & CO-FUNDED VOUCHERS                            */}
      {/* =================================================================== */}
      {subTab === 'platform_vouchers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form className="adm-card" onSubmit={(e) => void handleCreateVoucher(e)} style={{ gap: 12 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Ticket size={18} weight="duotone" color="#2563eb" />
                <span>Phát hành Voucher Toàn Sàn / Đồng tài trợ (Co-funded Shopee/TikTok Model)</span>
              </h3>
              <div className="adm-muted" style={{ fontSize: 12, marginTop: 2 }}>
                Voucher Toàn Sàn cho phép người mua lưu 1-click trên Trang chủ và <strong>áp dụng cộng dồn cùng Voucher của Shop</strong> tại bước thanh toán.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
              <div>
                <label className="adm-field-label">Mã Voucher *</label>
                <input
                  className="adm-input"
                  value={vCode}
                  onChange={(e) => setVCode(e.target.value.toUpperCase())}
                  placeholder="VD: MIXI1212"
                  required
                />
              </div>
              <div>
                <label className="adm-field-label">Tiêu đề hiển thị *</label>
                <input
                  className="adm-input"
                  value={vTitle}
                  onChange={(e) => setVTitle(e.target.value)}
                  placeholder="VD: Giảm 12% toàn sàn 12.12"
                  required
                />
              </div>
              <div>
                <label className="adm-field-label">Gắn vào Chiến dịch</label>
                <select className="adm-select" value={vCampaignId} onChange={(e) => setVCampaignId(e.target.value)}>
                  <option value="">Toàn sàn (mọi lúc)</option>
                  {(dashboard?.campaigns ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="adm-field-label">Nguồn tài trợ chi phí</label>
                <select className="adm-select" value={vFunding} onChange={(e) => setVFunding(e.target.value as PlatformVoucherFundingType)}>
                  <option value="PLATFORM_100">100% Sàn MIXI tài trợ</option>
                  <option value="CO_FUNDED">Đồng tài trợ (Sàn + Shop chia sẻ)</option>
                </select>
              </div>
              {vFunding === 'CO_FUNDED' && (
                <div>
                  <label className="adm-field-label">Tỷ lệ Sàn trả (%) — Shop trả {100 - vPlatformShare}%</label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    className="adm-input"
                    value={vPlatformShare}
                    onChange={(e) => setVPlatformShare(Number(e.target.value))}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <div>
                <label className="adm-field-label">Kiểu giảm</label>
                <select className="adm-select" value={vDiscountType} onChange={(e) => setVDiscountType(e.target.value as 'PERCENT' | 'FIXED')}>
                  <option value="PERCENT">Phần trăm (%)</option>
                  <option value="FIXED">Số tiền cố định (₫)</option>
                </select>
              </div>
              <div>
                <label className="adm-field-label">Mức giảm *</label>
                <input type="number" min={1} className="adm-input" value={vDiscountVal} onChange={(e) => setVDiscountVal(Number(e.target.value))} required />
              </div>
              {vDiscountType === 'PERCENT' && (
                <div>
                  <label className="adm-field-label">Giảm tối đa (₫)</label>
                  <input type="number" min={0} className="adm-input" value={vMaxDiscount} onChange={(e) => setVMaxDiscount(Number(e.target.value))} />
                </div>
              )}
              <div>
                <label className="adm-field-label">Đơn tối thiểu (₫)</label>
                <input type="number" min={0} className="adm-input" value={vMinOrder} onChange={(e) => setVMinOrder(Number(e.target.value))} />
              </div>
              <div>
                <label className="adm-field-label">Giới hạn lượt dùng</label>
                <input type="number" min={1} className="adm-input" value={vUsageLimit} onChange={(e) => setVUsageLimit(Number(e.target.value))} />
              </div>
              <div>
                <label className="adm-field-label">Trần ngân sách Sàn (₫)</label>
                <input type="number" min={0} className="adm-input" value={vBudgetCap} onChange={(e) => setVBudgetCap(Number(e.target.value))} />
              </div>
              <div>
                <label className="adm-field-label">Hạn sử dụng</label>
                <input type="datetime-local" className="adm-input" value={vEndsAt} onChange={(e) => setVEndsAt(e.target.value)} required />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-muted)' }}>Ngành áp dụng (trống = mọi ngành):</span>
                {CATEGORY_OPTIONS.map((opt) => (
                  <label key={opt.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={vCats.includes(opt.value)}
                      onChange={(e) =>
                        setVCats((prev) =>
                          e.target.checked ? [...prev, opt.value] : prev.filter((c) => c !== opt.value),
                        )
                      }
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <button type="submit" className="adm-btn adm-btn-primary" disabled={savingVoucher}>
                <Plus size={14} weight="bold" /> {savingVoucher ? 'Đang phát hành...' : 'Phát hành Voucher Toàn Sàn'}
              </button>
            </div>
          </form>

          <div className="adm-card">
            <div className="adm-table-wrap">
              <table className="adm-data-table">
                <thead>
                  <tr>
                    <th>Mã &amp; Mô tả</th>
                    <th>Cơ chế tài trợ</th>
                    <th>Mức giảm &amp; ĐK</th>
                    <th>Lượt dùng / Đã lưu</th>
                    <th>Ngân sách Sàn đã chi</th>
                    <th>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Điều khiển</th>
                  </tr>
                </thead>
                <tbody>
                  {(dashboard?.platformVouchers ?? []).map((v) => (
                    <tr key={v.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <code className="adm-code-chip">{v.code}</code>
                          <strong style={{ fontSize: 13 }}>{v.title}</strong>
                        </div>
                        <div className="adm-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                          Hết hạn: {formatShortDate(v.endsAt)}
                          {v.applicableCategories.length > 0 ? ` · Ngành: ${v.applicableCategories.join(', ')}` : ' · Toàn sàn'}
                        </div>
                      </td>
                      <td>
                        {v.fundingType === 'PLATFORM_100' ? (
                          <span className="adm-pill is-plum">Sàn tài trợ 100%</span>
                        ) : (
                          <span className="adm-pill" style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fde68a' }}>
                            Co-Fund: Sàn {v.platformSharePct}% · Shop {v.sellerSharePct}%
                          </span>
                        )}
                      </td>
                      <td>
                        <strong>
                          {v.discountType === 'PERCENT'
                            ? `Giảm ${v.discountValue}%${v.maxDiscount ? ` (tối đa ${formatVnd(v.maxDiscount)})` : ''}`
                            : `Giảm ${formatVnd(v.discountValue)}`}
                        </strong>
                        <div className="adm-muted" style={{ fontSize: 11.5 }}>
                          Đơn tối thiểu {formatVnd(v.minOrderValue)}
                        </div>
                      </td>
                      <td>
                        <strong>{v.usedCount}</strong> / {v.usageLimit} lượt
                        <div className="adm-muted" style={{ fontSize: 11.5 }}>
                          {v.claimedCount} người đã lưu
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: '#2563eb' }}>{formatVnd(v.spentPlatformSubsidy)}</strong>
                        {v.totalBudgetCap && (
                          <div className="adm-muted" style={{ fontSize: 11.5 }}>
                            Trần: {formatVnd(v.totalBudgetCap)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`adm-pill ${v.isActive ? 'is-ok' : 'is-err'}`}>
                          {v.isActive ? 'Đang chạy' : 'Đã tắt'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm"
                          disabled={busyId === v.id}
                          onClick={() => void handleToggleVoucher(v.id, !v.isActive)}
                        >
                          {v.isActive ? 'Tạm tắt' : 'Bật lại'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: SHOP VOUCHERS OVERSIGHT                                  */}
      {/* =================================================================== */}
      {subTab === 'shop_vouchers' && (
        <div className="adm-card" style={{ gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Ticket size={18} weight="duotone" color="#2563eb" />
              <span>Giám sát Voucher do các Gian hàng tự phát hành ({dashboard?.shopVouchers.length ?? 0} mã)</span>
            </h3>
            <div className="adm-muted" style={{ fontSize: 12, marginTop: 2 }}>
              Các mã này có thể kết hợp chồng thêm với 1 Voucher Toàn Sàn trong cùng một phiên Checkout.
            </div>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-data-table">
              <thead>
                <tr>
                  <th>Mã Voucher</th>
                  <th>Gian hàng phát hành</th>
                  <th>Mô tả ưu đãi</th>
                  <th>Mức giảm</th>
                  <th>Đơn tối thiểu</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {(dashboard?.shopVouchers ?? []).map((v, idx) => (
                  <tr key={`${v.shopId}-${v.code}-${idx}`}>
                    <td><code className="adm-code-chip">{v.code}</code></td>
                    <td style={{ fontWeight: 700 }}>{v.shopName}</td>
                    <td>{v.description || '—'}</td>
                    <td style={{ fontWeight: 700 }}>
                      {v.discountType === 'PERCENT'
                        ? `Giảm ${v.discountValue}%${v.maxDiscount ? ` (tối đa ${formatVnd(v.maxDiscount)})` : ''}`
                        : `Giảm ${formatVnd(v.discountValue)}`}
                    </td>
                    <td>{formatVnd(v.minOrderValue)}</td>
                    <td>
                      <span className={`adm-pill ${v.isActive ? 'is-ok' : 'is-err'}`}>
                        {v.isActive ? 'Đang chạy' : 'Đã tắt'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 5: TOP SLOGAN MARQUEE BAR EDITOR                            */}
      {/* =================================================================== */}
      {subTab === 'top_slogan' && (
        <div className="adm-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 750 }}>
                Thanh Slogan Chạy Chữ Đầu Trang (Toàn Sàn)
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--adm-muted, #64748b)' }}>
                Hiển thị ở mép trên cùng các trang mua sắm. Dùng dấu <code>•</code> để ngăn cách nhiều thông điệp chạy nối tiếp nhau.
              </p>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 650, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={sloganEnabled}
                onChange={(e) => setSloganEnabled(e.target.checked)}
                style={{ width: 17, height: 17, accentColor: '#2563eb' }}
              />
              <span>{sloganEnabled ? 'Đang bật hiển thị' : 'Đang tạm ẩn'}</span>
            </label>
          </div>

          {/* Live Preview */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-muted, #64748b)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Xem trước trực tiếp
            </div>
            {sloganEnabled ? (
              <TopSloganBar
                preview={{
                  enabled: true,
                  text: sloganText || 'Nhập nội dung slogan của bạn...',
                  linkUrl: sloganLinkUrl,
                  bgColor: sloganBgColor,
                  textColor: sloganTextColor,
                  speedSeconds: sloganSpeed,
                }}
              />
            ) : (
              <div style={{ padding: '10px 14px', borderRadius: 10, border: '1px dashed var(--adm-border, #cbd5e1)', fontSize: 13, color: 'var(--adm-muted, #64748b)' }}>
                Thanh slogan đang được tắt — bật ô &ldquo;Đang bật hiển thị&rdquo; ở góc trên để xem trước.
              </div>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveTopSlogan(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="adm-field-label" htmlFor="adm-slogan-text">Nội dung slogan chạy chữ *</label>
              <textarea
                id="adm-slogan-text"
                className="adm-input"
                rows={2}
                maxLength={320}
                value={sloganText}
                onChange={(e) => setSloganText(e.target.value)}
                placeholder="VD: Freeship 100K cho đơn từ 99K  •  Đổi trả miễn phí 30 ngày  •  100% Chính hãng"
              />
              <div style={{ fontSize: 11.5, color: 'var(--adm-muted, #64748b)', marginTop: 4 }}>
                {sloganText.length}/320 ký tự · Rê chuột lên thanh chữ ở trang mua sắm sẽ tự động tạm dừng để khách đọc.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div>
                <label className="adm-field-label" htmlFor="adm-slogan-link">Đường dẫn khi khách bấm vào (tùy chọn)</label>
                <input
                  id="adm-slogan-link"
                  className="adm-input"
                  type="text"
                  maxLength={180}
                  value={sloganLinkUrl}
                  onChange={(e) => setSloganLinkUrl(e.target.value)}
                  placeholder="/account?tab=vouchers hoặc để trống"
                />
              </div>

              <div>
                <label className="adm-field-label" htmlFor="adm-slogan-speed">
                  Tốc độ chạy: <strong>{sloganSpeed} giây / vòng</strong> ({sloganSpeed <= 16 ? 'Nhanh' : sloganSpeed >= 36 ? 'Chậm rãi' : 'Vừa phải'})
                </label>
                <input
                  id="adm-slogan-speed"
                  type="range"
                  min={8}
                  max={50}
                  step={2}
                  value={sloganSpeed}
                  onChange={(e) => setSloganSpeed(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#2563eb', marginTop: 8 }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--adm-muted, #64748b)' }}>Bộ màu nhanh:</span>
                {SLOGAN_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="adm-btn adm-btn-sm"
                    onClick={() => {
                      setSloganBgColor(preset.bgColor);
                      setSloganTextColor(preset.textColor);
                    }}
                    style={{
                      background: preset.bgColor,
                      color: preset.textColor,
                      borderColor: 'rgba(15,23,42,0.14)',
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12, marginLeft: 'auto' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span>Màu nền</span>
                  <input
                    type="color"
                    value={sloganBgColor}
                    onChange={(e) => setSloganBgColor(e.target.value)}
                    style={{ width: 32, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span>Màu chữ</span>
                  <input
                    type="color"
                    value={sloganTextColor}
                    onChange={(e) => setSloganTextColor(e.target.value)}
                    style={{ width: 32, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
              <button
                type="submit"
                className="adm-btn adm-btn-primary"
                disabled={savingSlogan}
              >
                <CheckCircle size={15} weight="bold" />
                <span>{savingSlogan ? 'Đang lưu...' : 'Lưu & Áp dụng ngay'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 6: SEASONAL UI THEME & ICON PACK SWITCHER (ADMIN CONTROL)   */}
      {/* =================================================================== */}
      {subTab === 'ui_theme_pack' && (
        <div className="adm-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: 16.5, fontWeight: 780, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkle size={18} weight="fill" color="#0a68ff" />
                <span>Bộ Giao Diện Nút &amp; Icon Toàn Sàn (Meta 2026 ⇄ Giáng Sinh Noel)</span>
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--adm-muted, #64748b)' }}>
                Chuyển đổi 1 chạm đồng bộ toàn bộ nút bấm Liquid-Glass, bộ 8 icon Shortcut 2K, linh vật Trợ lý AI và hiệu ứng lễ hội trên mọi trang người mua.
              </p>
            </div>
            <Link to="/" className="adm-btn adm-btn-sm" target="_blank" rel="noreferrer">
              <ArrowSquareOut size={14} /> Xem Trang Chủ Live
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            {/* Pack 1: Christmas Noel 2026 */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setUiPack('CHRISTMAS_2026')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setUiPack('CHRISTMAS_2026');
                }
              }}
              style={{
                padding: 18,
                borderRadius: 14,
                border: uiPack === 'CHRISTMAS_2026' ? '2px solid #dc2626' : '1px solid var(--adm-line, #dce7f5)',
                background: uiPack === 'CHRISTMAS_2026' ? 'rgba(220, 38, 38, 0.05)' : 'var(--adm-surface, #ffffff)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                transition: 'border-color 0.16s ease, box-shadow 0.16s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 15 }}>Bộ Giáng Sinh Noel 2026</strong>
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 760,
                    background: uiPack === 'CHRISTMAS_2026' ? '#dc2626' : '#f1f5f9',
                    color: uiPack === 'CHRISTMAS_2026' ? '#ffffff' : '#64748b',
                  }}
                >
                  {uiPack === 'CHRISTMAS_2026' ? 'Đang chọn' : 'Lễ hội mùa đông'}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--adm-muted, #64748b)', lineHeight: 1.45 }}>
                8 icon Shortcut khung đỏ-tuyết-chuông vàng Nano Banana 3, Linh vật Robot đội mũ Ông già Noel, hộp quà Noel 100K, ánh băng trên nút Liquid-Glass và tùy chọn tuyết rơi nhẹ 60fps.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <img src="/tiki-ui/shortcut-1212.png" alt="12.12 Noel" width={46} height={46} style={{ objectFit: 'contain' }} />
                <img src="/tiki-ui/shortcut-tryon.png" alt="Thử đồ Noel" width={46} height={46} style={{ objectFit: 'contain' }} />
                <img src="/tiki-ui/noel-mascot-santa.png" alt="Robot Santa" width={46} height={46} style={{ objectFit: 'contain' }} />
                <img src="/tiki-ui/noel-promo-gift.png" alt="Hộp quà Noel" width={46} height={46} style={{ objectFit: 'contain' }} />
              </div>
              <label
                onClick={(e) => e.stopPropagation()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 620, marginTop: 4, cursor: 'pointer' }}
              >
                <input
                  type="checkbox"
                  checked={snowfallEnabled}
                  disabled={uiPack !== 'CHRISTMAS_2026'}
                  onChange={(e) => setSnowfallEnabled(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: '#dc2626' }}
                />
                <span>Bật hiệu ứng tuyết rơi siêu nhẹ (60fps, không che nội dung)</span>
              </label>
            </div>

            {/* Pack 2: Meta 2026 Standard */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setUiPack('META_2026')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setUiPack('META_2026');
                }
              }}
              style={{
                padding: 18,
                borderRadius: 14,
                border: uiPack === 'META_2026' ? '2px solid #0a68ff' : '1px solid var(--adm-line, #dce7f5)',
                background: uiPack === 'META_2026' ? 'rgba(10, 104, 255, 0.05)' : 'var(--adm-surface, #ffffff)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                transition: 'border-color 0.16s ease, box-shadow 0.16s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 15 }}>Bộ Meta 2026 Thường (Quanh Năm)</strong>
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 760,
                    background: uiPack === 'META_2026' ? '#0a68ff' : '#f1f5f9',
                    color: uiPack === 'META_2026' ? '#ffffff' : '#64748b',
                  }}
                >
                  {uiPack === 'META_2026' ? 'Đang chọn' : 'Tiêu chuẩn 2026'}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--adm-muted, #64748b)', lineHeight: 1.45 }}>
                Nút bấm Tactile Liquid-Glass ánh viền kính tinh tế kết hợp trọn bộ 8 icon Shortcut 3D Clay bóng nổi xanh cobalt – vàng kim – đỏ san hô dùng quanh năm.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <img src="/tiki-ui/meta-shortcut-sale.png" alt="Sale 3D Clay" width={46} height={46} style={{ objectFit: 'contain' }} />
                <img src="/tiki-ui/meta-shortcut-tryon.png" alt="Thử đồ 3D Clay" width={46} height={46} style={{ objectFit: 'contain' }} />
                <img src="/tiki-ui/meta-shortcut-ai.png" alt="Robot AI 3D Clay" width={46} height={46} style={{ objectFit: 'contain' }} />
                <img src="/tiki-ui/meta-shortcut-voucher.png" alt="Voucher 3D Clay" width={46} height={46} style={{ objectFit: 'contain' }} />
              </div>
              <span style={{ fontSize: 12, color: 'var(--adm-muted, #64748b)', marginTop: 4 }}>
                Tự động tắt tuyết rơi, giữ nguyên toàn bộ icon danh mục 3D Clay không trùng lặp.
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={savingUiPack}
              onClick={() => void handleSaveUiThemePack(uiPack, snowfallEnabled)}
            >
              <CheckCircle size={15} weight="bold" />
              <span>{savingUiPack ? 'Đang đồng bộ...' : 'Lưu & Áp dụng Toàn sàn'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Rejection reason modal */}
      {rejectTarget && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="adm-modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Từ chối sản phẩm tham gia chiến dịch</h3>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setRejectTarget(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="adm-muted" style={{ fontSize: 13 }}>
              Sản phẩm: <strong>{rejectTarget.productName}</strong>
            </div>
            <div>
              <label className="adm-field-label">Lý do gửi phản hồi về Kênh Người Bán</label>
              <textarea
                className="adm-input"
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="VD: Giá giảm chưa đủ sâu hoặc tồn kho quá thấp..."
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="adm-btn" onClick={() => setRejectTarget(null)}>Hủy</button>
              <button
                type="button"
                className="adm-btn adm-btn-primary"
                disabled={busyId === rejectTarget.id}
                onClick={() => void handleReviewNomination(rejectTarget.id, 'REJECTED', rejectNote)}
              >
                Xác nhận từ chối
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 8. FINANCE & COMMISSION SETTLEMENT TAB (WITH CO-FUND & SUBSIDY RECONCILIATION)
 * ========================================================================== */

interface AdminFinanceTabProps {
  token: string;
  onMutated: () => void;
}

export function AdminFinanceTab({ token, onMutated }: AdminFinanceTabProps) {
  const [data, setData] = useState<AdminFinanceDto | null>(null);
  const [rates, setRates] = useState<PlatformCommissionRatesDto>({
    FASHION: 8,
    LIPSTICK: 10,
    SKINCARE: 10,
    paymentFeePct: 2,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminFinance(token);
      setData(res);
      setRates(res.commissionRates);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu đối soát.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  async function handleSaveRates(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await updateAdminCommissionRates(token, rates);
      setNotice({
        type: 'ok',
        text: 'Đã cập nhật tỷ lệ Hoa hồng sàn & Phí cổng thanh toán (đã tính lại bảng đối soát và lưu nhật ký).',
      });
      await loadFinance();
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu biểu phí.',
      });
    } finally {
      setSaving(false);
    }
  }

  const totalPlatformRevenue =
    (data?.summary.totalCommissionVnd ?? 0) + (data?.summary.totalPaymentFeeVnd ?? 0);
  const netPlatformAfterSubsidy =
    totalPlatformRevenue - (data?.summary.totalPlatformSubsidyVnd ?? 0);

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

      <div className="adm-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">GMV Đơn Hoàn tất (Đủ ĐK chi trả)</div>
          <div className="adm-kpi-val is-plum">{formatVnd(data?.summary.completedGoodsVnd ?? 0)}</div>
          <div className="adm-kpi-sub">Đơn hàng đã hoàn thành</div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">Tiền Tạm giữ (Escrow)</div>
          <div className="adm-kpi-val">{formatVnd(data?.summary.escrowGoodsVnd ?? 0)}</div>
          <div className="adm-kpi-sub">Đơn chờ xác nhận &amp; đang giao</div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">Doanh thu Phí Sàn &amp; Trợ giá</div>
          <div className="adm-kpi-val" style={{ color: '#047857' }}>{formatVnd(totalPlatformRevenue)}</div>
          <div className="adm-kpi-sub">
            Trợ giá Voucher Sàn: -{formatVnd(data?.summary.totalPlatformSubsidyVnd ?? 0)} · Ròng: {formatVnd(netPlatformAfterSubsidy)}
          </div>
        </div>
        <div className="adm-kpi-card">
          <div className="adm-kpi-label">Thực chi trả Chủ Shop (Net Payout)</div>
          <div className="adm-kpi-val">{formatVnd(data?.summary.totalNetPayoutDueVnd ?? 0)}</div>
          <div className="adm-kpi-sub">
            Đã khấu trừ Hoa hồng, VNPay &amp; Co-Fund Shop ({formatVnd(data?.summary.totalSellerCoFundVnd ?? 0)})
          </div>
        </div>
      </div>

      {/* Commission Rate Config */}
      <form className="adm-card" onSubmit={(e) => void handleSaveRates(e)} style={{ gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Coin size={18} weight="duotone" color="#2563eb" />
              <span>Cấu hình Biểu phí Hoa hồng Ngành &amp; Cổng Thanh toán</span>
            </h3>
            <div className="adm-muted" style={{ fontSize: 12, marginTop: 2 }}>
              {data?.note ?? 'Số liệu đối soát được tính trực tiếp từ đơn hàng thực tế.'}
            </div>
          </div>
          <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={saving}>
            {saving ? 'Đang cập nhật...' : 'Áp dụng biểu phí mới'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <div>
            <label className="adm-field-label">Hoa hồng Thời trang (%)</label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={30}
              className="adm-input"
              value={rates.FASHION}
              onChange={(e) => setRates({ ...rates, FASHION: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="adm-field-label">Hoa hồng Son môi (%)</label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={30}
              className="adm-input"
              value={rates.LIPSTICK}
              onChange={(e) => setRates({ ...rates, LIPSTICK: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="adm-field-label">Hoa hồng Skincare (%)</label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={30}
              className="adm-input"
              value={rates.SKINCARE}
              onChange={(e) => setRates({ ...rates, SKINCARE: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="adm-field-label">Phí cổng VNPay (%)</label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={10}
              className="adm-input"
              value={rates.paymentFeePct}
              onChange={(e) => setRates({ ...rates, paymentFeePct: Number(e.target.value) })}
            />
          </div>
        </div>
      </form>

      {/* Per-Shop Settlement Table */}
      <div className="adm-card" style={{ gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Bảng Đối soát &amp; Payout Ròng từng Gian hàng (kèm Co-Fund Chiến dịch)</h3>
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => void loadFinance()}>
            <ArrowClockwise size={14} /> Làm mới
          </button>
        </div>

        <div className="adm-table-wrap">
          <table className="adm-data-table">
            <thead>
              <tr>
                <th>Gian hàng</th>
                <th>Đơn HT / Escrow</th>
                <th>GMV Hoàn tất</th>
                <th>Voucher Shop / Co-Fund</th>
                <th>Trợ giá Sàn</th>
                <th>Hoa hồng + VNPay</th>
                <th style={{ textAlign: 'right' }}>Payout Ròng</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="adm-muted" style={{ textAlign: 'center', padding: 28 }}>
                    Đang tính toán đối soát...
                  </td>
                </tr>
              ) : (
                (data?.shops ?? []).map((row) => (
                  <tr key={row.shopId}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                        <span>{row.shopName}</span>
                        {row.badge === 'MALL' && (
                          <span className="adm-badge-mall">
                            <Crown size={11} weight="fill" /> Mall
                          </span>
                        )}
                        {row.badge === 'PREFERRED' && <span className="adm-badge-pref">Yêu thích</span>}
                      </div>
                    </td>
                    <td>
                      <strong>{row.completedOrders}</strong> / <span className="adm-muted">{row.escrowOrders}</span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatVnd(row.completedGoodsVnd)}</td>
                    <td>
                      <div>-{formatVnd(row.voucherSubsidyByShopVnd)}</div>
                      {(row.sellerCoFundVnd ?? 0) > 0 && (
                        <div style={{ fontSize: 11, color: '#b45309', fontWeight: 600 }}>
                          Co-Fund: -{formatVnd(row.sellerCoFundVnd ?? 0)}
                        </div>
                      )}
                    </td>
                    <td style={{ color: '#047857', fontWeight: 600 }}>
                      {(row.platformSubsidyVnd ?? 0) > 0 ? `+${formatVnd(row.platformSubsidyVnd ?? 0)}` : '0₫'}
                    </td>
                    <td style={{ color: '#2563eb' }}>
                      -{formatVnd(row.platformCommissionVnd + row.paymentGatewayFeeVnd)}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 800, color: '#231d29' }}>
                      {formatVnd(row.netPayoutDueVnd)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
