import {
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  Funnel,
  Package,
  Storefront,
  X,
} from '@phosphor-icons/react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  buildShopPath,
  type CategoryTreeNodeDto,
  type PublicProductDto,
  type PublicShopDto,
} from '../services/catalogApi';
import '../styles/department-discovery.css';

export interface PriceBand {
  id: string;
  label: string;
  min: number;
  max: number | null;
}

export const PRICE_BANDS: PriceBand[] = [
  { id: '0-200k', label: '0 - 200.000đ', min: 0, max: 200_000 },
  { id: '200k-300k', label: '200.000đ - 300.000đ', min: 200_000, max: 300_000 },
  { id: '300k-500k', label: '300.000đ - 500.000đ', min: 300_000, max: 500_000 },
  { id: '500k+', label: '> 500.000đ', min: 500_000, max: null },
];

export interface ColorSwatchDef {
  key: string;
  label: string;
  hex: string;
  border?: string;
  keywords: string[];
}

export const COLOR_SWATCHES: ColorSwatchDef[] = [
  { key: 'den', label: 'Đen', hex: '#111827', keywords: ['đen', 'black', 'than'] },
  { key: 'trang', label: 'Trắng', hex: '#ffffff', border: '#cbd5e1', keywords: ['trắng', 'white', 'kem', 'ivory'] },
  { key: 'xanh-navy', label: 'Xanh đậm', hex: '#1e3a5f', keywords: ['navy', 'xanh đen', 'xanh đậm', 'xanh than', 'indigo'] },
  { key: 'xanh-duong', label: 'Xanh dương', hex: '#2563eb', keywords: ['xanh dương', 'xanh lam', 'blue', 'cobalt', 'xanh biển', 'xanh nhạt', 'sky'] },
  { key: 'xam', label: 'Xám', hex: '#9ca3af', keywords: ['xám', 'ghi', 'grey', 'gray', 'bạc'] },
  { key: 'be', label: 'Be', hex: '#e5d3b3', keywords: ['be', 'beige', 'nude', 'cát', 'khaki', 'kaki'] },
  { key: 'nau', label: 'Nâu', hex: '#7c4a2d', keywords: ['nâu', 'brown', 'cafe', 'cà phê', 'chocolate', 'đất'] },
  { key: 'do', label: 'Đỏ', hex: '#dc2626', keywords: ['đỏ', 'red', 'đô', 'burgundy', 'rượu', 'gạch', 'cam đất'] },
  { key: 'hong', label: 'Hồng', hex: '#f472b6', keywords: ['hồng', 'pink', 'rose', 'đào', 'peach'] },
  { key: 'xanh-la', label: 'Xanh lá', hex: '#16a34a', keywords: ['xanh lá', 'rêu', 'green', 'olive', 'mint', 'bơ', 'ngọc'] },
  { key: 'vang', label: 'Vàng', hex: '#facc15', keywords: ['vàng', 'yellow', 'gold', 'chanh'] },
  { key: 'cam', label: 'Cam', hex: '#f97316', keywords: ['cam', 'orange', 'san hô', 'coral'] },
  { key: 'tim', label: 'Tím', hex: '#a855f7', keywords: ['tím', 'purple', 'lavender', 'violet'] },
];

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', 'XXL', '3XL', '4XL', 'FREESIZE'];

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

export function extractProductSizes(product: PublicProductDto): string[] {
  const out = new Set<string>();
  for (const variant of product.variants ?? []) {
    for (const [k, v] of Object.entries(variant.attributes ?? {})) {
      const key = k.toLowerCase();
      if (key.includes('size') || key.includes('kích') || key.includes('cỡ')) {
        const clean = String(v).trim().toUpperCase();
        if (clean && clean.length <= 10) out.add(clean);
      }
    }
  }
  return [...out];
}

export function extractProductColors(product: PublicProductDto): string[] {
  const matched = new Set<string>();
  const textParts: string[] = [];
  for (const variant of product.variants ?? []) {
    for (const [k, v] of Object.entries(variant.attributes ?? {})) {
      const key = k.toLowerCase();
      if (
        key.includes('color') ||
        key.includes('màu') ||
        key.includes('tone') ||
        key.includes('shade') ||
        key.includes('phân loại') ||
        key.includes('option')
      ) {
        textParts.push(String(v));
      }
    }
  }
  const combined = normalizeText(textParts.join(' '));
  if (!combined) return [];
  for (const swatch of COLOR_SWATCHES) {
    if (swatch.keywords.some((kw) => combined.includes(kw))) {
      matched.add(swatch.key);
    }
  }
  return [...matched];
}

export function matchesSizeFilter(product: PublicProductDto, selectedSize: string): boolean {
  if (!selectedSize) return true;
  return extractProductSizes(product).includes(selectedSize.toUpperCase());
}

export function matchesColorFilter(product: PublicProductDto, selectedColor: string): boolean {
  if (!selectedColor) return true;
  return extractProductColors(product).includes(selectedColor);
}

export function matchesPriceFilter(product: PublicProductDto, priceBandId: string): boolean {
  if (!priceBandId) return true;
  const band = PRICE_BANDS.find((b) => b.id === priceBandId);
  if (!band) return true;
  const prices = (product.variants ?? [])
    .map((v) => v.sellingPrice)
    .filter((p) => Number.isFinite(p) && p > 0);
  if (prices.length === 0) return false;
  const minPrice = Math.min(...prices);
  if (minPrice < band.min) return false;
  if (band.max !== null && minPrice > band.max) return false;
  return true;
}

interface DepartmentVisualHeaderProps {
  departmentSlug: string;
  departmentLabel: string;
  categoryNode?: CategoryTreeNodeDto;
  deptProducts: PublicProductDto[];
  allShops: PublicShopDto[];
  selectedSubCategory: string;
  selectedShopId: string;
  onSelectSubCategory: (subName: string) => void;
  onSelectShop: (shopId: string) => void;
}

export function DepartmentVisualHeader({
  departmentSlug,
  departmentLabel,
  categoryNode,
  deptProducts,
  allShops,
  selectedSubCategory,
  selectedShopId,
  onSelectSubCategory,
  onSelectShop,
}: DepartmentVisualHeaderProps) {
  const brandScrollRef = useRef<HTMLDivElement>(null);

  // Build Visual Subcategory Cards using real product photos from deptProducts
  const subCategoryCards = useMemo(() => {
    const subs = (categoryNode?.subCategories ?? [])
      .filter((s) => (s.productCount ?? 0) > 0)
      .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0))
      .slice(0, 8);

    return subs.map((sub) => {
      const match =
        deptProducts.find(
          (p) =>
            p.subCategory?.toLowerCase() === sub.name.toLowerCase() &&
            (p.images?.length ?? 0) > 0,
        ) ??
        deptProducts.find(
          (p) =>
            p.name.toLowerCase().includes(sub.name.toLowerCase().split(/[\/,&]/)[0].trim()) &&
            (p.images?.length ?? 0) > 0,
        );
      return {
        slug: sub.slug,
        name: sub.name,
        count: sub.productCount,
        imageUrl: match?.images?.[0] ?? null,
      };
    });
  }, [categoryNode, deptProducts]);

  // Smart Gender-Aware Shop Wall:
  // Only shops that actually have active products in this department appear here!
  // Men's-only shop -> only in Nam; Women's-only -> only in Nữ; Both/Unisex -> BOTH!
  const departmentShops = useMemo(() => {
    const countsByShop = new Map<string, number>();
    for (const p of deptProducts) {
      countsByShop.set(p.shopId, (countsByShop.get(p.shopId) ?? 0) + 1);
    }
    return allShops
      .filter((s) => (countsByShop.get(s.shopId) ?? 0) > 0)
      .map((s) => ({ ...s, deptCount: countsByShop.get(s.shopId) ?? 0 }))
      .sort((a, b) => {
        const badgeWeight = (b?: string) => (b === 'MALL' ? 2 : b === 'PREFERRED' ? 1 : 0);
        const diff = badgeWeight(b.badge) - badgeWeight(a.badge);
        if (diff !== 0) return diff;
        return b.deptCount - a.deptCount;
      });
  }, [allShops, deptProducts]);

  const scrollBrands = (dir: -1 | 1) => {
    brandScrollRef.current?.scrollBy({ left: dir * 420, behavior: 'smooth' });
  };

  if (departmentSlug === 'all') return null;

  return (
    <div className="dept-discovery-top">
      {/* 1. Coolmate-style Visual Subcategory Cards */}
      {subCategoryCards.length > 0 && (
        <section className="dept-visual-cats" aria-label={`Danh mục ${departmentLabel}`}>
          <div className="dept-section-head">
            <h2>Danh mục {departmentLabel}</h2>
            {selectedSubCategory && (
              <button
                type="button"
                className="dept-clear-chip"
                onClick={() => onSelectSubCategory('')}
              >
                <span>Đang chọn: {selectedSubCategory}</span>
                <X size={13} weight="bold" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="dept-cat-cards">
            {subCategoryCards.map((card) => {
              const active = selectedSubCategory === card.name;
              return (
                <button
                  key={card.slug}
                  type="button"
                  className={`dept-cat-card ${active ? 'is-active' : ''}`}
                  onClick={() => onSelectSubCategory(active ? '' : card.name)}
                  aria-pressed={active}
                >
                  <div className="dept-cat-card-media">
                    {card.imageUrl ? (
                      <img src={card.imageUrl} alt={card.name} loading="lazy" />
                    ) : (
                      <div className="dept-cat-card-fallback">
                        <Package size={28} weight="duotone" />
                      </div>
                    )}
                    <div className="dept-cat-card-scrim" />
                    <span className="dept-cat-card-count">{card.count}</span>
                    <span className="dept-cat-card-label">{card.name}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Smart Gender-Aware Brand / Shop Logo Wall (2 rows) */}
      {departmentShops.length > 0 && (
        <section className="dept-brand-wall" aria-label={`Thương hiệu ${departmentLabel}`}>
          <div className="dept-section-head">
            <div className="dept-section-title-group">
              <h2>Thương hiệu {departmentLabel}</h2>
              <span className="dept-section-sub">
                {departmentShops.length} gian hàng chính hãng có sản phẩm trong danh mục này
              </span>
            </div>
            <div className="dept-brand-nav">
              {selectedShopId && (
                <button
                  type="button"
                  className="dept-clear-chip"
                  onClick={() => onSelectShop('')}
                >
                  <span>Tất cả shop</span>
                  <X size={13} weight="bold" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="dept-scroll-btn"
                aria-label="Cuộn trái"
                onClick={() => scrollBrands(-1)}
              >
                <CaretLeft size={16} weight="bold" />
              </button>
              <button
                type="button"
                className="dept-scroll-btn"
                aria-label="Cuộn phải"
                onClick={() => scrollBrands(1)}
              >
                <CaretRight size={16} weight="bold" />
              </button>
            </div>
          </div>

          <div className="dept-brand-grid-wrap" ref={brandScrollRef}>
            <div className="dept-brand-grid">
              {departmentShops.map((shop) => {
                const active = selectedShopId === shop.shopId;
                return (
                  <button
                    key={shop.shopId}
                    type="button"
                    className={`dept-brand-tile ${active ? 'is-active' : ''}`}
                    onClick={() => onSelectShop(active ? '' : shop.shopId)}
                    aria-pressed={active}
                    title={`${shop.shopName} (${shop.deptCount} sản phẩm)`}
                  >
                    {shop.logoUrl ? (
                      <img
                        src={shop.logoUrl}
                        alt={shop.shopName}
                        className="dept-brand-logo"
                        loading="lazy"
                      />
                    ) : (
                      <span className="dept-brand-fallback">
                        <Storefront size={18} weight="duotone" />
                        <span>{shop.shopName}</span>
                      </span>
                    )}
                    <span className="dept-brand-meta">
                      <span className="dept-brand-name">{shop.shopName}</span>
                      <span className="dept-brand-count">{shop.deptCount} SP</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

interface DepartmentFilterSidebarProps {
  departmentSlug: string;
  categoryNode?: CategoryTreeNodeDto;
  deptProducts: PublicProductDto[];
  allShops: PublicShopDto[];
  selectedSubCategory: string;
  selectedShopId: string;
  selectedGender: string;
  selectedSize: string;
  selectedColor: string;
  selectedPriceBand: string;
  stockOnly: boolean;
  onUpdate: (changes: Record<string, string | undefined>) => void;
  onResetAll: () => void;
  hasAnyFilter: boolean;
}

export function DepartmentFilterSidebar({
  departmentSlug,
  categoryNode,
  deptProducts,
  allShops,
  selectedSubCategory,
  selectedShopId,
  selectedGender,
  selectedSize,
  selectedColor,
  selectedPriceBand,
  stockOnly,
  onUpdate,
  onResetAll,
  hasAnyFilter,
}: DepartmentFilterSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    sub: true,
    shop: true,
    gender: true,
    size: true,
    color: true,
    price: true,
  });

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const subCategories = useMemo(
    () =>
      (categoryNode?.subCategories ?? [])
        .filter((s) => (s.productCount ?? 0) > 0)
        .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0)),
    [categoryNode],
  );

  const deptShops = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of deptProducts) {
      counts.set(p.shopId, (counts.get(p.shopId) ?? 0) + 1);
    }
    return allShops
      .filter((s) => (counts.get(s.shopId) ?? 0) > 0)
      .map((s) => ({ ...s, deptCount: counts.get(s.shopId) ?? 0 }))
      .sort((a, b) => b.deptCount - a.deptCount);
  }, [allShops, deptProducts]);

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    for (const p of deptProducts) {
      for (const s of extractProductSizes(p)) set.add(s);
    }
    return [...set].sort((a, b) => {
      const ia = SIZE_ORDER.indexOf(a);
      const ib = SIZE_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [deptProducts]);

  const availableColors = useMemo(() => {
    const present = new Set<string>();
    for (const p of deptProducts) {
      for (const c of extractProductColors(p)) present.add(c);
    }
    return COLOR_SWATCHES.filter((sw) => present.has(sw.key));
  }, [deptProducts]);

  const isFashionDept = departmentSlug === 'thoi-trang-nam' || departmentSlug === 'thoi-trang-nu';
  const activeShopObj = deptShops.find((s) => s.shopId === selectedShopId);

  return (
    <aside className="dept-sidebar" aria-label="Bộ lọc sản phẩm">
      <div className="dept-sidebar-head">
        <span className="dept-sidebar-title">
          <Funnel size={16} weight="bold" aria-hidden="true" />
          <span>Bộ lọc</span>
        </span>
        <div className="dept-sidebar-head-actions">
          {hasAnyFilter && (
            <button type="button" className="dept-sidebar-reset" onClick={onResetAll}>
              Xóa lọc
            </button>
          )}
          <button
            type="button"
            className="dept-mobile-toggle"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? 'Ẩn lọc' : 'Mở bộ lọc'}
          </button>
        </div>
      </div>

      <div className={`dept-sidebar-body ${mobileOpen ? 'is-open' : ''}`}>
        {/* 1. Nhóm sản phẩm */}
        {subCategories.length > 0 && (
          <div className="dept-filter-group">
            <button
              type="button"
              className="dept-filter-group-head"
              onClick={() => toggleGroup('sub')}
              aria-expanded={openGroups.sub}
            >
              <span>Nhóm sản phẩm</span>
              <CaretDown size={14} className={openGroups.sub ? 'is-open' : ''} />
            </button>
            {openGroups.sub && (
              <ul className="dept-radio-list">
                {subCategories.map((sub) => {
                  const active = selectedSubCategory === sub.name;
                  return (
                    <li key={sub.slug}>
                      <button
                        type="button"
                        className={`dept-radio-item ${active ? 'is-active' : ''}`}
                        onClick={() => onUpdate({ subCategory: active ? undefined : sub.name })}
                      >
                        <span className="dept-radio-dot" aria-hidden="true" />
                        <span className="dept-radio-label">{sub.name}</span>
                        <span className="dept-radio-count">{sub.productCount}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* 2. Giới tính (for Fashion departments) */}
        {isFashionDept && (
          <div className="dept-filter-group">
            <button
              type="button"
              className="dept-filter-group-head"
              onClick={() => toggleGroup('gender')}
              aria-expanded={openGroups.gender}
            >
              <span>Giới tính</span>
              <CaretDown size={14} className={openGroups.gender ? 'is-open' : ''} />
            </button>
            {openGroups.gender && (
              <ul className="dept-radio-list">
                {(departmentSlug === 'thoi-trang-nam'
                  ? [
                      { value: 'MALE', label: 'Nam' },
                      { value: 'UNISEX', label: 'Unisex' },
                    ]
                  : [
                      { value: 'FEMALE', label: 'Nữ' },
                      { value: 'UNISEX', label: 'Unisex' },
                    ]
                ).map((g) => {
                  const active = selectedGender === g.value;
                  return (
                    <li key={g.value}>
                      <button
                        type="button"
                        className={`dept-radio-item ${active ? 'is-active' : ''}`}
                        onClick={() => onUpdate({ gender: active ? undefined : g.value })}
                      >
                        <span className="dept-radio-dot" aria-hidden="true" />
                        <span className="dept-radio-label">{g.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* 3. Kích thước (Coolmate pill grid) */}
        {availableSizes.length > 0 && (
          <div className="dept-filter-group">
            <button
              type="button"
              className="dept-filter-group-head"
              onClick={() => toggleGroup('size')}
              aria-expanded={openGroups.size}
            >
              <span>Kích thước</span>
              <CaretDown size={14} className={openGroups.size ? 'is-open' : ''} />
            </button>
            {openGroups.size && (
              <div className="dept-size-grid">
                {availableSizes.slice(0, 12).map((sz) => {
                  const active = selectedSize.toUpperCase() === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      className={`dept-size-pill ${active ? 'is-active' : ''}`}
                      onClick={() => onUpdate({ size: active ? undefined : sz })}
                      aria-pressed={active}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 4. Màu sắc (Real Color Swatches) */}
        {availableColors.length > 0 && (
          <div className="dept-filter-group">
            <button
              type="button"
              className="dept-filter-group-head"
              onClick={() => toggleGroup('color')}
              aria-expanded={openGroups.color}
            >
              <span>Màu sắc</span>
              <CaretDown size={14} className={openGroups.color ? 'is-open' : ''} />
            </button>
            {openGroups.color && (
              <div className="dept-color-grid">
                {availableColors.map((sw) => {
                  const active = selectedColor === sw.key;
                  return (
                    <button
                      key={sw.key}
                      type="button"
                      className={`dept-color-item ${active ? 'is-active' : ''}`}
                      onClick={() => onUpdate({ color: active ? undefined : sw.key })}
                      aria-pressed={active}
                      title={sw.label}
                    >
                      <span
                        className="dept-color-circle"
                        style={{
                          background: sw.hex,
                          borderColor: sw.border ?? 'rgba(148,163,184,0.35)',
                        }}
                      >
                        {active && (
                          <Check
                            size={12}
                            weight="bold"
                            color={sw.key === 'trang' || sw.key === 'be' || sw.key === 'vang' ? '#0f172a' : '#ffffff'}
                          />
                        )}
                      </span>
                      <span className="dept-color-name">{sw.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. Giá */}
        <div className="dept-filter-group">
          <button
            type="button"
            className="dept-filter-group-head"
            onClick={() => toggleGroup('price')}
            aria-expanded={openGroups.price}
          >
            <span>Giá</span>
            <CaretDown size={14} className={openGroups.price ? 'is-open' : ''} />
          </button>
          {openGroups.price && (
            <ul className="dept-check-list">
              {PRICE_BANDS.map((band) => {
                const active = selectedPriceBand === band.id;
                return (
                  <li key={band.id}>
                    <button
                      type="button"
                      className={`dept-check-item ${active ? 'is-active' : ''}`}
                      onClick={() => onUpdate({ price: active ? undefined : band.id })}
                    >
                      <span className="dept-checkbox-box" aria-hidden="true">
                        {active && <Check size={11} weight="bold" />}
                      </span>
                      <span>{band.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* 6. Gian hàng trong danh mục này */}
        {deptShops.length > 0 && (
          <div className="dept-filter-group">
            <button
              type="button"
              className="dept-filter-group-head"
              onClick={() => toggleGroup('shop')}
              aria-expanded={openGroups.shop}
            >
              <span>Gian hàng ({deptShops.length})</span>
              <CaretDown size={14} className={openGroups.shop ? 'is-open' : ''} />
            </button>
            {openGroups.shop && (
              <>
                <ul className="dept-radio-list is-scrollable">
                  {deptShops.map((shop) => {
                    const active = selectedShopId === shop.shopId;
                    return (
                      <li key={shop.shopId}>
                        <button
                          type="button"
                          className={`dept-radio-item ${active ? 'is-active' : ''}`}
                          onClick={() => onUpdate({ shopId: active ? undefined : shop.shopId })}
                        >
                          <span className="dept-radio-dot" aria-hidden="true" />
                          <span className="dept-radio-label">{shop.shopName}</span>
                          <span className="dept-radio-count">{shop.deptCount}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {activeShopObj && (
                  <Link className="dept-visit-shop-link" to={buildShopPath(activeShopObj)}>
                    <Storefront size={14} weight="duotone" />
                    <span>Vào gian hàng {activeShopObj.shopName} →</span>
                  </Link>
                )}
              </>
            )}
          </div>
        )}

        {/* 7. Còn hàng */}
        <div className="dept-filter-group">
          <button
            type="button"
            className={`dept-check-item ${stockOnly ? 'is-active' : ''}`}
            onClick={() => onUpdate({ stock: stockOnly ? undefined : '1' })}
          >
            <span className="dept-checkbox-box" aria-hidden="true">
              {stockOnly && <Check size={11} weight="bold" />}
            </span>
            <span>Chỉ hiện sản phẩm còn hàng</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
