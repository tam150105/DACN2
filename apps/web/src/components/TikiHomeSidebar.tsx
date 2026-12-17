import { CaretRight, Sparkle, Storefront } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { useSeasonalPack } from '../context/SeasonalPackContext';
import type { CategoryTreeNodeDto } from '../services/catalogApi';

export interface TikiHomeSidebarProps {
  activeDepartmentSlug: string;
  activeSubCategory: string;
  activeCategory?: string;
  categories: CategoryTreeNodeDto[];
  compareCount: number;
  onSelectDepartment: (slug: string) => void;
  onSelectLipstick: () => void;
  onSelectSubCategory: (departmentSlug: string, subCategory: string) => void;
  onOpenPromo: () => void;
  onOpenTryOn: () => void;
  onOpenVisualSearch: () => void;
  onOpenChat: () => void;
  onOpenCompare: () => void;
}

const PRIMARY_SIDEBAR_ITEMS = [
  { slug: 'all', label: 'Tất cả sản phẩm', icon: '/tiki-ui/cat-mall-clay.png' },
  { slug: 'thoi-trang-nam', label: 'Thời trang nam', icon: '/tiki-ui/cat-tshirt-clay.png' },
  { slug: 'thoi-trang-nu', label: 'Thời trang nữ', icon: '/tiki-ui/meta-shortcut-women.png' },
  { slug: 'sac-dep', label: 'Sắc đẹp & Skincare', icon: '/tiki-ui/meta-shortcut-beauty.png' },
] as const;

function resolveSubCategoryIcon(name: string, deptSlug: string): string {
  const low = name.toLowerCase();
  if (low.includes('khoác') || low.includes('hoodie') || low.includes('jacket')) {
    return '/tiki-ui/cat-jacket.png';
  }
  if (low.includes('vest') || low.includes('blazer') || low.includes('sơ mi')) {
    return '/tiki-ui/cat-blazer.png';
  }
  if (low.includes('quần đùi') || low.includes('short')) {
    return '/tiki-ui/cat-shorts.png';
  }
  if (low.includes('quần') || low.includes('jean') || low.includes('trouser')) {
    return '/tiki-ui/cat-pants.png';
  }
  if (low.includes('son')) {
    return '/tiki-ui/cat-lipstick.png';
  }
  if (low.includes('váy') || low.includes('đầm')) {
    return '/tiki-ui/meta-shortcut-women.png';
  }
  if (deptSlug === 'thoi-trang-nam') return '/tiki-ui/cat-tshirt-clay.png';
  if (deptSlug === 'thoi-trang-nu') return '/tiki-ui/meta-shortcut-women.png';
  return '/tiki-ui/meta-shortcut-beauty.png';
}

export function TikiHomeSidebar({
  activeDepartmentSlug,
  activeSubCategory,
  activeCategory,
  categories,
  compareCount,
  onSelectDepartment,
  onSelectLipstick,
  onSelectSubCategory,
  onOpenPromo,
  onOpenTryOn,
  onOpenVisualSearch,
  onOpenChat,
  onOpenCompare,
}: TikiHomeSidebarProps) {
  const { isChristmas } = useSeasonalPack();

  const popularSubs = categories
    .flatMap((node) =>
      (node.subCategories ?? []).slice(0, 2).map((sub) => ({
        deptSlug: node.slug,
        name: sub.name,
        icon: resolveSubCategoryIcon(sub.name, node.slug),
      })),
    )
    .slice(0, 4);

  return (
    <aside className="tiki-sidebar" aria-label="Danh mục và tiện ích MIXI">
      {/* Top Welcome Promo Card (Seasonal Noel / Meta 2026) */}
      <button type="button" className="tiki-side-promo" onClick={onOpenPromo}>
        <div className="tiki-side-promo-copy">
          <strong>
            {isChristmas ? 'QUÀ NOEL ĐẾN 100K – ĐƠN ĐẦU TIÊN' : 'ƯU ĐÃI ĐẾN 100K – ĐƠN ĐẦU TIÊN'}
          </strong>
          <span>Giảm 50K + Freeship 50K · Lưu sẵn trong kho mã MIXI</span>
        </div>
        <div className="tiki-side-promo-thumb">
          <img
            src={isChristmas ? '/tiki-ui/noel-promo-gift.png' : '/tiki-ui/promo-gift.png'}
            alt=""
            width={46}
            height={46}
          />
          <span className="tiki-side-promo-pill">-100K</span>
        </div>
      </button>

      {/* Main Category List with Distinct 32x32 3D Clay Icons */}
      <nav className="tiki-side-card" aria-label="Danh mục ngành hàng">
        <div className="tiki-side-title" role="heading" aria-level={3}>Danh mục</div>
        <ul className="tiki-side-list" role="list">
          {PRIMARY_SIDEBAR_ITEMS.map((item) => {
            const isActive =
              !activeSubCategory &&
              activeCategory !== 'LIPSTICK' &&
              activeDepartmentSlug === item.slug;
            return (
              <li key={item.slug}>
                <button
                  type="button"
                  className={`tiki-side-row ${isActive ? 'is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectDepartment(item.slug)}
                >
                  <img src={item.icon} alt="" className="tiki-side-icon" width={32} height={32} />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}

          <li>
            <button
              type="button"
              className={`tiki-side-row ${activeCategory === 'LIPSTICK' ? 'is-active' : ''}`}
              aria-current={activeCategory === 'LIPSTICK' ? 'page' : undefined}
              onClick={onSelectLipstick}
            >
              <img
                src="/tiki-ui/cat-lipstick.png"
                alt=""
                className="tiki-side-icon"
                width={32}
                height={32}
              />
              <span>Son môi &amp; Trang điểm</span>
            </button>
          </li>

          {popularSubs.map((sub) => {
            const isActive = activeSubCategory === sub.name;
            return (
              <li key={`${sub.deptSlug}-${sub.name}`}>
                <button
                  type="button"
                  className={`tiki-side-row ${isActive ? 'is-active' : ''}`}
                  onClick={() => onSelectSubCategory(sub.deptSlug, sub.name)}
                >
                  <img src={sub.icon} alt="" className="tiki-side-icon" width={32} height={32} />
                  <span>{sub.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Tiện ích AI MIXI Card */}
      <section className="tiki-side-card" aria-label="Tiện ích AI MIXI">
        <div className="tiki-side-title" role="heading" aria-level={3}>
          <span>Tiện ích AI</span>
          <Sparkle size={14} weight="fill" className="tiki-side-spark" aria-hidden="true" />
        </div>
        <ul className="tiki-side-list" role="list">
          <li>
            <button type="button" className="tiki-side-row" onClick={onOpenTryOn}>
              <img src="/tiki-ui/meta-shortcut-tryon.png" alt="" className="tiki-side-icon" width={32} height={32} />
              <span>Phòng Thử Đồ Ảo AI</span>
              <em className="tiki-side-tag">Mới</em>
            </button>
          </li>
          <li>
            <button type="button" className="tiki-side-row" onClick={onOpenVisualSearch}>
              <img src="/tiki-ui/meta-shortcut-visual.png" alt="" className="tiki-side-icon" width={32} height={32} />
              <span>Tìm đồ bằng Ảnh</span>
            </button>
          </li>
          <li>
            <button type="button" className="tiki-side-row" onClick={onOpenChat}>
              <img
                src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
                alt=""
                className="tiki-side-icon is-round"
                width={32}
                height={32}
              />
              <span>Trợ lý Tư vấn AI</span>
            </button>
          </li>
          <li>
            <button type="button" className="tiki-side-row" onClick={onOpenCompare}>
              <img src="/tiki-ui/meta-shortcut-compare.png" alt="" className="tiki-side-icon" width={32} height={32} />
              <span>Bàn Cân AI Đối Đầu</span>
              {compareCount > 0 && <em className="tiki-side-count">{compareCount}/3</em>}
            </button>
          </li>
        </ul>
      </section>

      {/* Bán hàng cùng MIXI Card */}
      <Link to="/seller" className="tiki-side-seller">
        <span className="tiki-side-seller-ico" aria-hidden="true">
          <Storefront size={18} weight="duotone" />
        </span>
        <span>Bán hàng cùng MIXI</span>
        <CaretRight size={14} weight="bold" aria-hidden="true" />
      </Link>
    </aside>
  );
}
