import {
  ArrowLeft,
  ArrowsOutSimple,
  Briefcase,
  Buildings,
  Check,
  Coffee,
  DownloadSimple,
  Heart,
  LockSimple,
  MagnifyingGlass,
  MagicWand,
  Scales,
  ShareNetwork,
  ShieldCheck,
  ShoppingBag,
  ShoppingCartSimple,
  Sparkle,
  SunHorizon,
  TShirt,
  UserFocus,
  X,
} from '@phosphor-icons/react';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { ZendoLogo } from '../../components/ZendoLogo';
import {
  fetchPublicCatalog,
  formatVnd,
  getProductImageUrl,
  PublicProductDto,
  PublicSkuDto,
  requestBuyerVirtualTryOn,
  VirtualTryOnGender,
  VirtualTryOnMode,
  VirtualTryOnResultDto,
  VirtualTryOnScene,
} from '../../services/catalogApi';
import { addCartItem, fetchCart, loadBuyerSession } from '../../services/orderApi';
import '../../styles/try-on-studio.css';

type WardrobeSource = 'ALL' | 'CART' | 'SAVED';
type GarmentSlotFilter = 'ALL' | 'TOP' | 'BOTTOM' | 'DRESS' | 'OUTER' | 'BAG';

interface SavedBodyProfile {
  gender: VirtualTryOnGender;
  heightCm: number;
  weightKg: number;
}

interface LookbookEntry {
  id: string;
  createdAt: number;
  result: VirtualTryOnResultDto;
  items: PublicProductDto[];
  scene: VirtualTryOnScene;
  mode: VirtualTryOnMode;
  usedPersonalPhoto: boolean;
}

const BODY_PROFILE_KEY = 'mixi_tryon_body_profile_v1';
const FAVORITES_KEY = 'dacn2_buyer_favorites_v1';

const SCENES: Array<{ code: VirtualTryOnScene; label: string; icon: typeof Sparkle }> = [
  { code: 'STUDIO', label: 'Studio sáng', icon: Sparkle },
  { code: 'STREET', label: 'Dạo phố', icon: Buildings },
  { code: 'CAFE', label: 'Quán Cafe', icon: Coffee },
  { code: 'OFFICE', label: 'Công sở', icon: Briefcase },
  { code: 'PARTY', label: 'Tiệc · Noel', icon: MagicWand },
  { code: 'BEACH', label: 'Phố biển', icon: SunHorizon },
];

const QUICK_STYLE_NOTES = [
  'Sơ vin gọn gàng',
  'Oversize năng động',
  'Thanh lịch đi làm',
  'Phối đồ đi tiệc tối',
];

const LOADING_STEPS = [
  'Đang phân tích tỷ lệ dáng người & ánh sáng...',
  'Đang dựng phom vải, họa tiết & độ rũ trang phục...',
  'Đang đồng bộ không gian & bóng đổ tự nhiên...',
  'Đang hoàn thiện ảnh Lookbook độ nét cao...',
];

const SLOT_FILTERS: Array<{ key: GarmentSlotFilter; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'TOP', label: 'Áo' },
  { key: 'BOTTOM', label: 'Quần' },
  { key: 'DRESS', label: 'Váy · Đầm' },
  { key: 'OUTER', label: 'Áo khoác' },
  { key: 'BAG', label: 'Túi · Phụ kiện' },
];

function isOuterwearTryOnItem(p: Pick<PublicProductDto, 'name' | 'subCategory'>): boolean {
  const low = `${p.name} ${p.subCategory || ''}`.toLowerCase();
  return !/(quần lót|đồ lót|boxer|sịp|bra\b|áo lót|áo ngực|lót nam|lót nữ|underwear|briefs|tất cổ|vớ cổ)/.test(low);
}

function inferSlot(p: Pick<PublicProductDto, 'name' | 'subCategory'>): GarmentSlotFilter {
  const low = `${p.name} ${p.subCategory || ''}`.toLowerCase();
  if (!isOuterwearTryOnItem(p)) return 'BAG';
  if (/(balo|túi|bag|tote|ví|cặp|mũ|nón|dép|giày|sandal)/.test(low)) return 'BAG';
  if (/(váy|đầm|chân váy|dress|skirt)/.test(low)) return 'DRESS';
  if (/(khoác|jacket|blazer|vest|cardigan|hoodie|măng tô|phao)/.test(low)) return 'OUTER';
  if (/(quần|jeans|denim|short|kaki|jogger|âu|ống rộng|ống suông)/.test(low)) return 'BOTTOM';
  return 'TOP';
}

function slotLabelVi(slot: GarmentSlotFilter): string {
  if (slot === 'TOP') return 'Áo';
  if (slot === 'BOTTOM') return 'Quần';
  if (slot === 'DRESS') return 'Váy · Đầm';
  if (slot === 'OUTER') return 'Áo khoác';
  if (slot === 'BAG') return 'Phụ kiện';
  return 'Thời trang';
}

function estimateBodyAndSize(gender: VirtualTryOnGender, heightCm: number, weightKg: number) {
  const hM = Math.max(1.35, Math.min(2.05, heightCm / 100));
  const bmi = weightKg / (hM * hM);
  const buildLabel =
    bmi < 18.8 ? 'Dáng mảnh mai' : bmi < 22.8 ? 'Dáng cân đối' : bmi < 25.8 ? 'Dáng khỏe khoắn' : 'Dáng đầy đặn';

  let size = 'L';
  if (gender === 'FEMALE') {
    if (heightCm <= 158 && weightKg <= 48) size = 'S';
    else if (heightCm <= 165 && weightKg <= 56) size = 'M';
    else if (heightCm <= 172 && weightKg <= 65) size = 'L';
    else size = 'XL';
  } else {
    if (heightCm <= 165 && weightKg <= 56) size = 'S';
    else if (heightCm <= 171 && weightKg <= 64) size = 'M';
    else if (heightCm <= 178 && weightKg <= 74) size = 'L';
    else if (heightCm <= 184 && weightKg <= 84) size = 'XL';
    else size = 'XXL';
  }
  return { buildLabel, targetSize: size };
}

function pickBestVariantForSize(product: PublicProductDto, targetSize: string): PublicSkuDto | null {
  const inStock = product.variants.filter((v) => v.stock > 0);
  const pool = inStock.length > 0 ? inStock : product.variants;
  if (pool.length === 0) return null;

  const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL'];
  const getSz = (v: PublicSkuDto) =>
    String(v.attributes?.size || v.attributes?.['kích cỡ'] || v.attributes?.Size || '')
      .trim()
      .toUpperCase();

  const exact = pool.find((v) => getSz(v) === targetSize);
  if (exact) return exact;

  const tIdx = order.indexOf(targetSize);
  const sized = pool.filter((v) => order.includes(getSz(v)));
  if (sized.length > 0 && tIdx !== -1) {
    return sized.reduce((best, cur) =>
      Math.abs(order.indexOf(getSz(cur)) - tIdx) < Math.abs(order.indexOf(getSz(best)) - tIdx) ? cur : best,
    );
  }
  return pool[0];
}

function minProductPrice(p: PublicProductDto): number {
  const prices = p.variants.map((v) => v.sellingPrice).filter((n) => n > 0);
  return prices.length > 0 ? Math.min(...prices) : 0;
}

function loadSavedProfile(): SavedBodyProfile {
  try {
    const raw = JSON.parse(localStorage.getItem(BODY_PROFILE_KEY) || 'null') as Partial<SavedBodyProfile> | null;
    if (raw && typeof raw.heightCm === 'number' && typeof raw.weightKg === 'number') {
      const gender: VirtualTryOnGender =
        raw.gender === 'MALE' || raw.gender === 'FEMALE' || raw.gender === 'UNISEX' ? raw.gender : 'UNISEX';
      return {
        gender,
        heightCm: Math.max(140, Math.min(200, Math.round(raw.heightCm))),
        weightKg: Math.max(35, Math.min(120, Math.round(raw.weightKg))),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { gender: 'UNISEX', heightCm: 170, weightKg: 60 };
}

function loadSavedProductIds(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function VirtualTryOnStudioPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const buyer = useMemo(() => loadBuyerSession(), []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initialProfile = useMemo(() => loadSavedProfile(), []);
  const [gender, setGender] = useState<VirtualTryOnGender>(initialProfile.gender);
  const [heightCm, setHeightCm] = useState<number>(initialProfile.heightCm);
  const [weightKg, setWeightKg] = useState<number>(initialProfile.weightKg);

  const [mode, setMode] = useState<VirtualTryOnMode>(() =>
    searchParams.get('mode') === 'COMPARE_AB' ? 'COMPARE_AB' : 'OUTFIT',
  );
  const [scene, setScene] = useState<VirtualTryOnScene>('STUDIO');
  const [customNote, setCustomNote] = useState('');

  const [personFile, setPersonFile] = useState<File | null>(null);
  const [personPreview, setPersonPreview] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<PublicProductDto[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [cartProductIds, setCartProductIds] = useState<string[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [savedIds] = useState<string[]>(loadSavedProductIds);

  const [rack, setRack] = useState<PublicProductDto[]>([]);
  const [panelTab, setPanelTab] = useState<'wardrobe' | 'profile'>('wardrobe');
  const [source, setSource] = useState<WardrobeSource>('ALL');
  const [slotFilter, setSlotFilter] = useState<GarmentSlotFilter>('ALL');
  const [queryText, setQueryText] = useState('');

  const [generating, setGenerating] = useState(false);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [lookbook, setLookbook] = useState<LookbookEntry[]>([]);
  const [activeLookId, setActiveLookId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [addingAll, setAddingAll] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean; showCartLink?: boolean } | null>(null);

  // Persist body measurements automatically so returning visits are 1-tap
  useEffect(() => {
    try {
      localStorage.setItem(BODY_PROFILE_KEY, JSON.stringify({ gender, heightCm, weightKg }));
    } catch {
      // ignore
    }
  }, [gender, heightCm, weightKg]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Animate loading stage copy during ~8-14s generation
  useEffect(() => {
    if (!generating) {
      setLoadingStepIdx(0);
      return;
    }
    const id = window.setInterval(() => {
      setLoadingStepIdx((prev) => Math.min(LOADING_STEPS.length - 1, prev + 1));
    }, 3200);
    return () => window.clearInterval(id);
  }, [generating]);

  // Load all FASHION catalog items & pre-fill rack from URL `?productId=` / `?ids=`
  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    void fetchPublicCatalog({ category: 'FASHION' })
      .then((res) => {
        if (!active) return;
        const items = res.products.filter((p) => p.category === 'FASHION');
        setCatalog(items);

        const singleId = (searchParams.get('productId') || '').trim();
        const multiIds = (searchParams.get('ids') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const targetIds = singleId ? [singleId, ...multiIds] : multiIds;
        if (targetIds.length > 0) {
          const picked = targetIds
            .map((id) => items.find((p) => p.id === id))
            .filter((p): p is PublicProductDto => Boolean(p))
            .slice(0, 3);
          if (picked.length > 0) setRack(picked);
        } else if (items.length > 0) {
          // Stage 1 signature top so the mirror immediately feels alive
          const firstTop = items.find((p) => inferSlot(p) === 'TOP') ?? items[0];
          setRack([firstTop]);
        }
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  // Load buyer cart so users can try on items currently in their cart
  useEffect(() => {
    if (!buyer?.accessToken) return;
    let alive = true;
    void fetchCart(buyer.accessToken)
      .then((cart) => {
        if (!alive) return;
        setCartCount(cart.totalItems ?? 0);
        const ids = cart.shopGroups.flatMap((g) => g.items.map((i) => i.productId));
        setCartProductIds([...new Set(ids)]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [buyer?.accessToken]);

  const { buildLabel, targetSize } = useMemo(
    () => estimateBodyAndSize(gender, heightCm, weightKg),
    [gender, heightCm, weightKg],
  );

  const filteredCatalog = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return catalog.filter((p) => {
      if (source === 'CART' && !cartProductIds.includes(p.id)) return false;
      if (source === 'SAVED' && !savedIds.includes(p.id)) return false;
      if (slotFilter !== 'ALL' && inferSlot(p) !== slotFilter) return false;
      if (q && !`${p.name} ${p.brand || ''} ${p.shopName} ${p.subCategory || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [catalog, source, cartProductIds, savedIds, slotFilter, queryText]);

  const maxRackItems = mode === 'COMPARE_AB' ? 2 : 3;

  function toggleRackItem(item: PublicProductDto) {
    setRack((prev) => {
      const exists = prev.some((r) => r.id === item.id);
      if (exists) return prev.filter((r) => r.id !== item.id);
      if (prev.length >= maxRackItems) {
        return [...prev.slice(1), item];
      }
      return [...prev, item];
    });
  }

  // 1-Tap AI Auto-Outfit composer (Top + Bottom + optional Outer matching gender!)
  function handleAutoOutfit() {
    const safeCatalog = catalog.filter(isOuterwearTryOnItem);
    const basePool = safeCatalog.length >= 3 ? safeCatalog : catalog;
    if (basePool.length === 0) return;
    const genderPool =
      gender === 'UNISEX'
        ? basePool
        : basePool.filter((p) => !p.targetGender || p.targetGender === gender || p.targetGender === 'UNISEX');
    const pool = genderPool.length >= 3 ? genderPool : basePool;

    const tops = pool.filter((p) => inferSlot(p) === 'TOP');
    const bottoms = pool.filter((p) => inferSlot(p) === 'BOTTOM' || inferSlot(p) === 'DRESS');
    const outers = pool.filter((p) => inferSlot(p) === 'OUTER');

    const pickRandom = <T,>(arr: T[]): T | null =>
      arr.length > 0 ? arr[Math.floor(Math.random() * arr.length)] : null;

    if (mode === 'COMPARE_AB') {
      const shuffled = [...(tops.length >= 2 ? tops : pool)].sort(() => Math.random() - 0.5);
      setRack(shuffled.slice(0, 2));
      setToast({ text: 'Đã chọn 2 mẫu đối chiếu A vs B phù hợp dáng người của bạn!' });
      return;
    }

    const picked: PublicProductDto[] = [];
    const top = pickRandom(tops) ?? pickRandom(pool);
    if (top) picked.push(top);
    const bot = pickRandom(bottoms.filter((b) => !picked.some((x) => x.id === b.id)));
    if (bot) picked.push(bot);
    const outer = pickRandom(outers.filter((o) => !picked.some((x) => x.id === o.id)));
    if (outer && picked.length < 3) picked.push(outer);

    setRack(picked.slice(0, 3));
    setToast({ text: `AI đã phối nhanh bộ ${picked.length} món chuẩn gu — bấm "Mặc thử ngay" để xem lên dáng!` });
  }

  function handleSelectPersonPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setToast({ text: 'Ảnh quá lớn (tối đa 5MB). Vui lòng chọn ảnh nhẹ hơn.', isError: true });
      return;
    }
    if (personPreview) URL.revokeObjectURL(personPreview);
    setPersonFile(file);
    setPersonPreview(URL.createObjectURL(file));
    setActiveLookId(null);
    setToast({ text: 'Đã đưa ảnh toàn thân vào Gương (RAM-only · không lưu máy chủ).' });
  }

  function clearPersonPhoto() {
    if (personPreview) URL.revokeObjectURL(personPreview);
    setPersonFile(null);
    setPersonPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleGenerateTryOn() {
    if (rack.length === 0) {
      setToast({ text: 'Hãy chọn ít nhất 1 món Thời trang bên Tủ đồ để mặc thử.', isError: true });
      return;
    }
    if (mode === 'COMPARE_AB' && rack.length < 2) {
      setToast({ text: 'Chế độ So sánh A vs B cần chọn đủ 2 mẫu sản phẩm.', isError: true });
      return;
    }

    setGenerating(true);
    setToast(null);
    const effectiveMode: VirtualTryOnMode =
      mode === 'COMPARE_AB' ? 'COMPARE_AB' : personFile ? 'PERSONAL' : 'OUTFIT';

    const res = await requestBuyerVirtualTryOn({
      productIds: rack.map((p) => p.id),
      mode: effectiveMode,
      gender,
      heightCm,
      weightKg,
      scene,
      customNote: customNote.trim() || undefined,
      personImageFile: personFile,
    });

    setGenerating(false);
    if (!res.ok) {
      setToast({ text: res.error, isError: true });
      return;
    }

    const entry: LookbookEntry = {
      id: `look_${Date.now()}`,
      createdAt: Date.now(),
      result: res.data,
      items: [...rack],
      scene,
      mode: effectiveMode,
      usedPersonalPhoto: Boolean(personFile),
    };
    setLookbook((prev) => [entry, ...prev].slice(0, 12));
    setActiveLookId(entry.id);
    setToast({ text: 'Hoàn tất ảnh mặc thử! Bạn có thể thêm cả bộ vào Giỏ với đúng Size AI khuyên.' });
  }

  const activeLook = useMemo(
    () => lookbook.find((l) => l.id === activeLookId) ?? null,
    [lookbook, activeLookId],
  );

  async function handleAddOutfitToCart() {
    const itemsToAdd = activeLook?.items ?? rack;
    if (itemsToAdd.length === 0) return;

    if (!buyer?.accessToken) {
      navigate(
        `/login?redirect=${encodeURIComponent('/try-on')}&reason=${encodeURIComponent('Đăng nhập để thêm cả bộ trang phục vừa mặc thử vào Giỏ hàng.')}`,
      );
      return;
    }

    setAddingAll(true);
    let addedCount = 0;
    let latestTotal = cartCount;

    for (const item of itemsToAdd) {
      const bestVariant = pickBestVariantForSize(item, targetSize);
      if (!bestVariant) continue;
      try {
        const cartRes = await addCartItem(buyer.accessToken, {
          productId: item.id,
          variantId: bestVariant.id,
          quantity: 1,
        });
        addedCount += 1;
        latestTotal = cartRes.totalItems ?? latestTotal + 1;
      } catch {
        // continue adding remaining items in outfit
      }
    }

    setCartCount(latestTotal);
    setAddingAll(false);
    if (addedCount > 0) {
      setToast({
        text: `Đã thêm ${addedCount}/${itemsToAdd.length} món (tự khớp Size ${targetSize}) vào Giỏ hàng MIXI!`,
        showCartLink: true,
      });
    } else {
      setToast({ text: 'Chưa thể thêm sản phẩm vào giỏ (có thể đã hết hàng).', isError: true });
    }
  }

  function handleDownloadLook() {
    if (!activeLook?.result.imageDataUrl) return;
    const a = document.createElement('a');
    a.href = activeLook.result.imageDataUrl;
    a.download = `mixi-tryon-${activeLook.scene.toLowerCase()}-${Date.now()}.png`;
    a.click();
  }

  async function handleShareLook() {
    const ids = (activeLook?.items ?? rack).map((p) => p.id).join(',');
    const url = `${window.location.origin}/try-on${ids ? `?ids=${encodeURIComponent(ids)}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast({ text: 'Đã sao chép liên kết phối đồ MIXI! Gửi ngay cho bạn bè xem cùng.' });
    } catch {
      setToast({ text: `Liên kết phòng thử đồ: ${url}` });
    }
  }

  const rackTotalPrice = useMemo(
    () => (activeLook?.items ?? rack).reduce((sum, p) => sum + minProductPrice(p), 0),
    [activeLook?.items, rack],
  );

  return (
    <div className="vto-page">
      {/* Studio Sticky Header */}
      <header className="vto-header">
        <div className="vto-header-inner">
          <div className="vto-header-left">
            <Link to="/" className="vto-back-btn">
              <ArrowLeft size={16} weight="bold" aria-hidden="true" />
              <span>Về sàn</span>
            </Link>
            <span className="vto-brand-divider" aria-hidden="true" />
            <Link to="/" aria-label="MIXI" style={{ textDecoration: 'none' }}>
              <ZendoLogo size="md" />
            </Link>
            <div className="vto-studio-title-wrap">
              <h1 className="vto-studio-title">Phòng Thử Đồ Ảo AI</h1>
              <span className="vto-engine-pill">
                <Sparkle size={12} weight="fill" aria-hidden="true" />
                Nano Banana 2.1
              </span>
            </div>
          </div>

          <div className="vto-header-right">
            <Link to="/compare" className="vto-header-link">
              <Scales size={16} weight="duotone" aria-hidden="true" />
              <span>Bàn cân AI</span>
            </Link>
            <Link to="/cart" className="vto-header-link">
              <ShoppingBag size={17} weight="duotone" aria-hidden="true" />
              <span>Giỏ hàng</span>
              {cartCount > 0 && <span className="vto-cart-count">{cartCount}</span>}
            </Link>
            <ThemeToggleButton compact />
          </div>
        </div>
      </header>

      {/* Feedback Toast */}
      {toast && (
        <div className="vto-toast" role="status">
          <div className={`vto-toast-inner ${toast.isError ? 'is-error' : ''}`}>
            <span>{toast.text}</span>
            {toast.showCartLink && (
              <Link to="/cart" className="vto-toast-link">
                Mở Giỏ hàng →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Hidden Personal Photo Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: 'none' }}
        onChange={handleSelectPersonPhoto}
      />

      {/* Main 2-Column Smart Mirror + Wardrobe Shell */}
      <main className="vto-shell">
        {/* ================= LEFT: SMART FULL-LENGTH MIRROR ================= */}
        <section className="vto-mirror-col" aria-label="Gương thử đồ thông minh">
          <div className="vto-stage-card">
            <div className="vto-stage-toolbar">
              <div className="vto-mode-switch" role="tablist" aria-label="Chế độ thử đồ">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'OUTFIT'}
                  className={`vto-mode-btn ${mode === 'OUTFIT' ? 'is-active' : ''}`}
                  onClick={() => setMode('OUTFIT')}
                >
                  <TShirt size={15} weight="duotone" aria-hidden="true" />
                  <span>Phối bộ (1–3 món)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'COMPARE_AB'}
                  className={`vto-mode-btn ${mode === 'COMPARE_AB' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMode('COMPARE_AB');
                    setRack((prev) => prev.slice(0, 2));
                  }}
                >
                  <Scales size={15} weight="duotone" aria-hidden="true" />
                  <span>So sánh A vs B</span>
                </button>
              </div>

              <span className="vto-privacy-pill" title="Ảnh cá nhân chỉ xử lý trong RAM, không lưu vào cơ sở dữ liệu">
                <LockSimple size={13} weight="fill" aria-hidden="true" />
                <span>Bảo mật RAM-only</span>
              </span>
            </div>

            {/* 3:4 Full-Length Smart Mirror */}
            <div className={`vto-mirror-frame ${activeLook?.mode === 'COMPARE_AB' ? 'is-compare' : ''}`}>
              {/* Top Overlay Badges */}
              <div className="vto-mirror-top-badges">
                <span className="vto-mirror-badge">
                  <Sparkle size={12} weight="fill" color="#fde047" aria-hidden="true" />
                  {activeLook
                    ? activeLook.mode === 'COMPARE_AB'
                      ? 'So sánh A vs B'
                      : activeLook.usedPersonalPhoto
                        ? 'Ảnh cá nhân của bạn'
                        : `Mẫu ${heightCm}cm · ${weightKg}kg`
                    : personPreview
                      ? 'Ảnh cá nhân sẵn sàng'
                      : `Gương AI · ${heightCm}cm · ${weightKg}kg (Size ${targetSize})`}
                </span>

                {activeLook ? (
                  <button
                    type="button"
                    className="vto-mirror-action-chip"
                    onClick={() => setLightboxUrl(activeLook.result.imageDataUrl)}
                  >
                    <ArrowsOutSimple size={14} weight="bold" aria-hidden="true" />
                    <span>Phóng to</span>
                  </button>
                ) : personPreview ? (
                  <button type="button" className="vto-mirror-action-chip" onClick={clearPersonPhoto}>
                    <X size={13} weight="bold" aria-hidden="true" />
                    <span>Đổi sang mẫu AI</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="vto-mirror-action-chip"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UserFocus size={14} weight="bold" aria-hidden="true" />
                    <span>Tải ảnh của bạn</span>
                  </button>
                )}
              </div>

              {/* Mirror Content: Result > Uploaded Person Photo > Editorial Staging */}
              {activeLook ? (
                <img
                  src={activeLook.result.imageDataUrl}
                  alt="Kết quả mặc thử AI MIXI"
                  className="vto-mirror-img"
                  onClick={() => setLightboxUrl(activeLook.result.imageDataUrl)}
                />
              ) : personPreview ? (
                <img src={personPreview} alt="Ảnh toàn thân của bạn" className="vto-mirror-user-photo" />
              ) : (
                <div className="vto-mirror-empty">
                  <div className="vto-mirror-arch">
                    <UserFocus size={36} weight="duotone" aria-hidden="true" />
                    <span style={{ fontSize: '0.72rem', fontWeight: 800 }}>Size {targetSize}</span>
                  </div>
                  <h2>Sẵn sàng lên dáng trong Gương AI</h2>
                  <p>
                    Chọn 1–3 món Thời trang ở tủ đồ bên phải, chọn bối cảnh rồi bấm{' '}
                    <strong>Mặc thử ngay</strong> — hoặc tải ảnh toàn thân của chính bạn.
                  </p>
                  {rack.length > 0 && (
                    <div className="vto-staged-thumbs">
                      {rack.map((item, idx) => (
                        <div key={item.id} className="vto-staged-thumb">
                          <img src={getProductImageUrl(item) || ''} alt={item.name} />
                          <span className="vto-staged-slot">
                            {mode === 'COMPARE_AB' ? (idx === 0 ? 'Mẫu A' : 'Mẫu B') : slotLabelVi(inferSlot(item))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="vto-empty-actions">
                    <button
                      type="button"
                      className="vto-btn-autofit"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <UserFocus size={15} weight="duotone" aria-hidden="true" />
                      <span>Tải ảnh toàn thân của bạn</span>
                    </button>
                    <button type="button" className="vto-btn-autofit" onClick={handleAutoOutfit}>
                      <MagicWand size={15} weight="duotone" aria-hidden="true" />
                      <span>AI Phối bộ nhanh</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Holographic 60fps Scan Overlay during Generation */}
              {generating && (
                <div className="vto-scan-overlay" aria-live="polite">
                  <div className="vto-scan-beam" aria-hidden="true" />
                  <div className="vto-scan-ring">
                    <Sparkle size={30} weight="fill" color="#fde047" aria-hidden="true" />
                  </div>
                  <h3 className="vto-scan-title">MIXI Nano Banana đang lên đồ cho bạn...</h3>
                  <p className="vto-scan-step">{LOADING_STEPS[loadingStepIdx]}</p>
                  <div className="vto-scan-progress">
                    <div
                      className="vto-scan-progress-fill"
                      style={{ width: `${Math.min(94, 24 + loadingStepIdx * 23)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 6 Scene Selector Grid */}
            <div className="vto-scene-block">
              <span className="vto-sub-label">Bối cảnh chụp Lookbook (6 không gian)</span>
              <div className="vto-scene-row">
                {SCENES.map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.code}
                      type="button"
                      className={`vto-scene-chip ${scene === s.code ? 'is-active' : ''}`}
                      onClick={() => setScene(s.code)}
                    >
                      <Icon size={14} weight={scene === s.code ? 'fill' : 'duotone'} aria-hidden="true" />
                      <span>{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Styling Note Chips */}
            <div className="vto-scene-block">
              <span className="vto-sub-label">Gợi ý phong cách mặc (tùy chọn)</span>
              <div className="vto-style-note-row">
                {QUICK_STYLE_NOTES.map((note) => {
                  const active = customNote === note;
                  return (
                    <button
                      key={note}
                      type="button"
                      className={`vto-note-pill ${active ? 'is-active' : ''}`}
                      onClick={() => setCustomNote(active ? '' : note)}
                    >
                      {note}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Result Insights + 1-Tap Add Whole Outfit to Cart */}
            {activeLook && (
              <div className="vto-result-panel">
                {activeLook.result.sizeRecommendation && (
                  <div className="vto-size-rec">
                    <ShieldCheck size={17} weight="fill" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{activeLook.result.sizeRecommendation.replace(/\*\*/g, '')}</span>
                  </div>
                )}
                {activeLook.result.stylistNote && (
                  <p className="vto-stylist-note">{activeLook.result.stylistNote}</p>
                )}

                <div className="vto-result-actions">
                  <button
                    type="button"
                    className="vto-btn-buy-all"
                    disabled={addingAll}
                    onClick={() => void handleAddOutfitToCart()}
                  >
                    <ShoppingCartSimple size={18} weight="bold" aria-hidden="true" />
                    <span>
                      {addingAll
                        ? 'Đang thêm vào giỏ...'
                        : `Thêm cả bộ (${activeLook.items.length} món · Size ${targetSize}) — ${formatVnd(rackTotalPrice)}`}
                    </span>
                  </button>
                  <button type="button" className="vto-btn-icon-outline" onClick={handleDownloadLook}>
                    <DownloadSimple size={16} weight="bold" aria-hidden="true" />
                    <span>Tải ảnh</span>
                  </button>
                  <button type="button" className="vto-btn-icon-outline" onClick={() => void handleShareLook()}>
                    <ShareNetwork size={16} weight="bold" aria-hidden="true" />
                    <span>Chia sẻ</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Session Lookbook History Strip */}
          {lookbook.length > 0 && (
            <div className="vto-lookbook-card">
              <div className="vto-lookbook-head">
                <strong>Lookbook đã thử trong phiên ({lookbook.length})</strong>
                <button
                  type="button"
                  className="vto-btn-clear"
                  onClick={() => setActiveLookId(null)}
                >
                  Về gương chuẩn bị
                </button>
              </div>
              <div className="vto-lookbook-strip">
                {lookbook.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`vto-lookbook-item ${entry.id === activeLookId ? 'is-active' : ''}`}
                    onClick={() => {
                      setActiveLookId(entry.id);
                      setRack(entry.items);
                    }}
                  >
                    <img src={entry.result.imageDataUrl} alt="Lookbook MIXI" />
                    <span className="vto-lookbook-meta">
                      {SCENES.find((s) => s.code === entry.scene)?.label || entry.scene}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ================= RIGHT: SMART WARDROBE & BODY PROFILE ================= */}
        <section className="vto-wardrobe-col" aria-label="Tủ đồ và hồ sơ dáng người">
          {/* Active Garment Rack Card */}
          <div className="vto-rack-card">
            <div className="vto-rack-head">
              <h2 className="vto-rack-title">
                {mode === 'COMPARE_AB'
                  ? `Kệ đối chiếu A vs B (${rack.length}/2)`
                  : `Bộ trang phục đang treo (${rack.length}/3)`}
              </h2>
              <div className="vto-rack-head-actions">
                <button type="button" className="vto-btn-autofit" onClick={handleAutoOutfit}>
                  <MagicWand size={14} weight="fill" aria-hidden="true" />
                  <span>AI Phối bộ 1 chạm</span>
                </button>
                {rack.length > 0 && (
                  <button type="button" className="vto-btn-clear" onClick={() => setRack([])}>
                    Xóa kệ
                  </button>
                )}
              </div>
            </div>

            <div className={`vto-rack-slots ${mode === 'COMPARE_AB' ? 'is-ab' : ''}`}>
              {Array.from({ length: maxRackItems }, (_, idx) => {
                const item = rack[idx];
                if (!item) {
                  return (
                    <div key={idx} className="vto-slot-box is-empty">
                      <span>
                        {mode === 'COMPARE_AB'
                          ? `+ Chọn Mẫu ${idx === 0 ? 'A' : 'B'}`
                          : idx === 0
                            ? '+ Chọn Áo'
                            : idx === 1
                              ? '+ Chọn Quần / Váy'
                              : '+ Khoác / Phụ kiện'}
                      </span>
                    </div>
                  );
                }
                const bestVar = pickBestVariantForSize(item, targetSize);
                const matchedSz =
                  bestVar?.attributes?.size || bestVar?.attributes?.['kích cỡ'] || targetSize;
                return (
                  <div key={item.id} className="vto-slot-box">
                    <img
                      src={getProductImageUrl(item) || ''}
                      alt={item.name}
                      className="vto-slot-thumb"
                    />
                    <div className="vto-slot-info">
                      <span className="vto-slot-tag">
                        {mode === 'COMPARE_AB' ? `Mẫu ${idx === 0 ? 'A' : 'B'}` : slotLabelVi(inferSlot(item))}
                      </span>
                      <span className="vto-slot-name">{item.name}</span>
                      <span className="vto-slot-size">Gợi ý: Size {String(matchedSz).toUpperCase()}</span>
                    </div>
                    <button
                      type="button"
                      className="vto-slot-rm"
                      onClick={() => toggleRackItem(item)}
                      aria-label={`Bỏ ${item.name}`}
                    >
                      <X size={11} weight="bold" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="vto-cta-generate"
              disabled={generating || rack.length === 0 || (mode === 'COMPARE_AB' && rack.length < 2)}
              onClick={() => void handleGenerateTryOn()}
            >
              <Sparkle size={18} weight="fill" aria-hidden="true" />
              <span>
                {generating
                  ? 'Đang tạo ảnh mặc thử AI...'
                  : mode === 'COMPARE_AB'
                    ? 'So sánh mặc thử A vs B ngay'
                    : personFile
                      ? `Mặc thử ${rack.length} món lên ảnh của bạn`
                      : `Mặc thử ngay (${rack.length} món · ${SCENES.find((s) => s.code === scene)?.label})`}
              </span>
            </button>
          </div>

          {/* 2-Tab Wardrobe / Body Profile Card */}
          <div className="vto-panel-card">
            <div className="vto-panel-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === 'wardrobe'}
                className={`vto-panel-tab ${panelTab === 'wardrobe' ? 'is-active' : ''}`}
                onClick={() => setPanelTab('wardrobe')}
              >
                <TShirt size={16} weight="duotone" aria-hidden="true" />
                <span>Tủ đồ MIXI ({catalog.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === 'profile'}
                className={`vto-panel-tab ${panelTab === 'profile' ? 'is-active' : ''}`}
                onClick={() => setPanelTab('profile')}
              >
                <UserFocus size={16} weight="duotone" aria-hidden="true" />
                <span>Dáng &amp; Ảnh của tôi ({heightCm}cm)</span>
              </button>
            </div>

            {panelTab === 'wardrobe' ? (
              <>
                {/* Source Filter Pills */}
                <div className="vto-source-row">
                  <button
                    type="button"
                    className={`vto-source-pill ${source === 'ALL' ? 'is-active' : ''}`}
                    onClick={() => setSource('ALL')}
                  >
                    <Sparkle size={13} weight="fill" aria-hidden="true" />
                    <span>Toàn sàn ({catalog.length})</span>
                  </button>
                  <button
                    type="button"
                    className={`vto-source-pill ${source === 'CART' ? 'is-active' : ''}`}
                    onClick={() => setSource('CART')}
                  >
                    <ShoppingBag size={13} weight="duotone" aria-hidden="true" />
                    <span>Giỏ hàng ({cartProductIds.length})</span>
                  </button>
                  <button
                    type="button"
                    className={`vto-source-pill ${source === 'SAVED' ? 'is-active' : ''}`}
                    onClick={() => setSource('SAVED')}
                  >
                    <Heart size={13} weight="duotone" aria-hidden="true" />
                    <span>Đã lưu ({savedIds.length})</span>
                  </button>
                </div>

                {/* Live Search */}
                <div className="vto-search-wrap">
                  <MagnifyingGlass size={16} className="vto-search-ico" aria-hidden="true" />
                  <input
                    type="search"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Tìm áo thun, sơ mi, quần jeans, váy đầm, áo khoác..."
                    className="vto-search-input"
                  />
                </div>

                {/* Garment Slot Filter Pills */}
                <div className="vto-slot-filter-row">
                  {SLOT_FILTERS.map((sf) => (
                    <button
                      key={sf.key}
                      type="button"
                      className={`vto-slot-pill ${slotFilter === sf.key ? 'is-active' : ''}`}
                      onClick={() => setSlotFilter(sf.key)}
                    >
                      {sf.label}
                    </button>
                  ))}
                </div>

                {/* 3-Column Garment Picker Grid */}
                {catalogLoading ? (
                  <p style={{ color: 'var(--vto-muted)', fontSize: '0.86rem', padding: '1rem 0' }}>
                    Đang mở Tủ đồ Thời trang MIXI...
                  </p>
                ) : filteredCatalog.length === 0 ? (
                  <p style={{ color: 'var(--vto-muted)', fontSize: '0.86rem', padding: '1rem 0' }}>
                    Chưa có món Thời trang phù hợp trong mục này. Hãy đổi sang tab Toàn sàn hoặc xóa từ khóa tìm kiếm.
                  </p>
                ) : (
                  <div className="vto-catalog-grid">
                    {filteredCatalog.slice(0, 48).map((item) => {
                      const pickedIdx = rack.findIndex((r) => r.id === item.id);
                      const isPicked = pickedIdx !== -1;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`vto-item-card ${isPicked ? 'is-picked' : ''}`}
                          onClick={() => toggleRackItem(item)}
                        >
                          <div className="vto-item-media">
                            <img
                              src={getProductImageUrl(item) || ''}
                              alt={item.name}
                              loading="lazy"
                            />
                            <span className="vto-item-slot-badge">{slotLabelVi(inferSlot(item))}</span>
                            {isPicked && (
                              <span className="vto-item-check">
                                {mode === 'COMPARE_AB' ? (
                                  pickedIdx === 0 ? 'A' : 'B'
                                ) : (
                                  <Check size={13} weight="bold" aria-hidden="true" />
                                )}
                              </span>
                            )}
                          </div>
                          <div className="vto-item-body">
                            <span className="vto-item-name">{item.name}</span>
                            <span className="vto-item-price">{formatVnd(minProductPrice(item))}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* Body Profile & Personal Photo Tab */
              <div className="vto-profile-box">
                <div className="vto-profile-summary">
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 800 }}>
                      Hồ sơ dáng đã lưu tự động trên máy
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--vto-muted)', marginTop: 2 }}>
                      {buildLabel} · {heightCm}cm · {weightKg}kg (lần sau vào là mặc thử 1 chạm!)
                    </div>
                  </div>
                  <span className="vto-profile-size-pill">Chuẩn Size {targetSize}</span>
                </div>

                {/* Gender Selector */}
                <div className="vto-slider-group">
                  <span className="vto-sub-label">Giới tính người mẫu</span>
                  <div className="vto-scene-row">
                    {(
                      [
                        { code: 'MALE', label: 'Nam (173cm / 65kg)', h: 173, w: 65 },
                        { code: 'FEMALE', label: 'Nữ (160cm / 49kg)', h: 160, w: 49 },
                        { code: 'UNISEX', label: 'Unisex (170cm / 60kg)', h: 170, w: 60 },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.code}
                        type="button"
                        className={`vto-scene-chip ${gender === g.code ? 'is-active' : ''}`}
                        onClick={() => {
                          setGender(g.code);
                          setHeightCm(g.h);
                          setWeightKg(g.w);
                        }}
                      >
                        {g.code === 'MALE' ? 'Nam' : g.code === 'FEMALE' ? 'Nữ' : 'Unisex'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Height Slider */}
                <div className="vto-slider-group">
                  <div className="vto-slider-head">
                    <span>Chiều cao</span>
                    <strong>{heightCm} cm</strong>
                  </div>
                  <div className="vto-slider-row">
                    <button
                      type="button"
                      className="vto-step-btn"
                      onClick={() => setHeightCm((h) => Math.max(140, h - 1))}
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min={140}
                      max={200}
                      value={heightCm}
                      onChange={(e) => setHeightCm(Number(e.target.value))}
                      className="vto-range-input"
                      aria-label="Chiều cao cm"
                    />
                    <button
                      type="button"
                      className="vto-step-btn"
                      onClick={() => setHeightCm((h) => Math.min(200, h + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Weight Slider */}
                <div className="vto-slider-group">
                  <div className="vto-slider-head">
                    <span>Cân nặng</span>
                    <strong>{weightKg} kg</strong>
                  </div>
                  <div className="vto-slider-row">
                    <button
                      type="button"
                      className="vto-step-btn"
                      onClick={() => setWeightKg((w) => Math.max(35, w - 1))}
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min={35}
                      max={120}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Number(e.target.value))}
                      className="vto-range-input"
                      aria-label="Cân nặng kg"
                    />
                    <button
                      type="button"
                      className="vto-step-btn"
                      onClick={() => setWeightKg((w) => Math.min(120, w + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Personal Full-Body Photo Dropzone */}
                <div className="vto-slider-group">
                  <span className="vto-sub-label">Ảnh toàn thân của bạn (Tùy chọn)</span>
                  {personPreview ? (
                    <div className="vto-upload-preview">
                      <img src={personPreview} alt="Ảnh cá nhân thử đồ" />
                      <div style={{ flex: 1 }}>
                        <strong style={{ fontSize: '0.86rem', display: 'block' }}>
                          Đang dùng ảnh cá nhân trong Gương
                        </strong>
                        <span style={{ fontSize: '0.76rem', color: 'var(--vto-muted)' }}>
                          Chỉ xử lý tạm trên RAM · Tự hủy ngay sau khi tạo ảnh.
                        </span>
                      </div>
                      <button type="button" className="vto-btn-icon-outline" onClick={clearPersonPhoto}>
                        Xóa ảnh
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="vto-upload-zone"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <UserFocus size={28} weight="duotone" color="#1d4ed8" aria-hidden="true" />
                      <strong style={{ fontSize: '0.88rem', color: 'var(--vto-ink)' }}>
                        Chọn ảnh toàn thân rõ mặt &amp; đứng thẳng
                      </strong>
                      <span style={{ fontSize: '0.76rem', color: 'var(--vto-muted)' }}>
                        Hỗ trợ JPG, PNG, WebP (≤ 5MB) · Cam kết RAM-only, không lưu trữ
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Fullscreen Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="vto-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to ảnh mặc thử"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            className="vto-lightbox-close"
            onClick={() => setLightboxUrl(null)}
            aria-label="Đóng"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
          <img src={lightboxUrl} alt="Ảnh mặc thử AI phóng to" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
