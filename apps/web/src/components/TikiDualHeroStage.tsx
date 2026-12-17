import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChristmasSectionFrostCap } from './ChristmasHomepageAtmosphere';
import { useSeasonalPack } from '../context/SeasonalPackContext';

export interface TikiDualHeroStageProps {
  featuredCampaignSlug?: string | null;
  featuredCampaignBadge?: string | null;
  minTrustScorePct?: number;
  compareCount: number;
  onOpenTryOn: () => void;
  onOpenVisualSearch: () => void;
  onOpenChat: (prompt?: string) => void;
  onSelectDepartment: (slug: string) => void;
  onJumpToSection: (elementId: string) => void;
}

export function TikiDualHeroStage({
  featuredCampaignSlug,
  featuredCampaignBadge,
  compareCount,
  onOpenTryOn,
  onOpenVisualSearch,
  onOpenChat,
  onSelectDepartment,
  onJumpToSection,
}: TikiDualHeroStageProps) {
  const navigate = useNavigate();
  const { isChristmas } = useSeasonalPack();
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const totalSlides = 4;

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % totalSlides);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const handleCampaignGo = () => {
    if (featuredCampaignSlug) {
      navigate(`/campaigns/${encodeURIComponent(featuredCampaignSlug)}`);
    } else {
      onJumpToSection('mixi-vouchers');
    }
  };

  const mixiSquad1212 = {
    id: 'real-mixi-squad',
    src: '/tiki-ui/banner-real-mixi-squad.jpg',
    alt: 'MIXI × Độ Mixi × Thầy Giáo Ba × Refund Gaming — 12.12 Siêu Sale Độc Quyền, Voucher 12 Triệu, Giảm đến 90%',
    onClick: handleCampaignGo,
    eager: true,
  };

  const mixiSquadNoel = {
    id: 'real-noel-squad',
    src: '/tiki-ui/banner-real-noel-squad.jpg',
    alt: 'MIXI NOEL 2026 — Tiệc Sale Giáng Sinh cùng Độ Mixi, Thầy Giáo Ba & Refund Gaming, X2 Voucher 12 Triệu',
    onClick: handleCampaignGo,
    eager: true,
  };

  const heroSlides = [
    isChristmas ? [mixiSquadNoel, mixiSquad1212] : [mixiSquad1212, mixiSquadNoel],
    [
      {
        id: 'real-loreal-mall',
        src: '/tiki-ui/banner-real-mall-models.jpg',
        alt: "L'Oréal Paris Elseve Hyaluron Pure × MIXI Mall Chính Hãng 100% — Freeship 0Đ",
        onClick: () => onSelectDepartment('sac-dep'),
        eager: false,
      },
      {
        id: 'real-couple-deal',
        src: '/tiki-ui/banner-real-couple-deal.jpg',
        alt: 'MIXI Mall — Deal To Hết Cỡ, Chốt Năm Rực Rỡ, Voucher giảm đến 35%, Freeship 0Đ',
        onClick: () => onJumpToSection('mixi-flash'),
        eager: false,
      },
    ],
    [
      {
        id: 'real-beauty-kol',
        src: '/tiki-ui/banner-real-beauty-kol.jpg',
        alt: 'MIXI Beauty 12.12 — 20H Voucher giảm đến 50%, Tuần Lễ Mỹ Phẩm Chính Hãng',
        onClick: () => onSelectDepartment('sac-dep'),
        eager: false,
      },
      {
        id: 'real-sky-group',
        src: '/tiki-ui/banner-real-sky-group.jpg',
        alt: '12.12 MIXI Ơi! Lên Deal Sốc — MIXI AI Chiêu Đãi Siêu Deal Giảm Đến 90%',
        onClick: onOpenTryOn,
        eager: false,
      },
    ],
    [
      {
        id: 'real-1212-group',
        src: '/tiki-ui/banner-real-1212-group.jpg',
        alt: 'MIXI 12.12 Siêu Sale Sinh Nhật — Voucher giảm đến 12 triệu đồng, Deal sốc giảm đến 90%',
        onClick: handleCampaignGo,
        eager: false,
      },
      {
        ...mixiSquad1212,
        id: 'real-mixi-squad-pair',
        eager: false,
      },
    ],
  ];

  const activePair = heroSlides[slideIdx] ?? heroSlides[0];

  const shortcuts = [
    {
      id: 'sale',
      label: featuredCampaignBadge || 'Siêu Hội 12.12',
      img: isChristmas ? '/tiki-ui/shortcut-1212.png' : '/tiki-ui/meta-shortcut-sale.png',
      badge: 'HOT',
      onClick: handleCampaignGo,
    },
    {
      id: 'tryon',
      label: 'Thử Đồ Ảo AI',
      img: isChristmas ? '/tiki-ui/shortcut-tryon.png' : '/tiki-ui/meta-shortcut-tryon.png',
      badge: 'AI',
      onClick: onOpenTryOn,
    },
    {
      id: 'visual',
      label: 'Tìm Bằng Ảnh',
      img: isChristmas ? '/tiki-ui/shortcut-visual.png' : '/tiki-ui/meta-shortcut-visual.png',
      onClick: onOpenVisualSearch,
    },
    {
      id: 'chat',
      label: 'Trợ Lý AI MIXI',
      img: isChristmas ? '/tiki-ui/shortcut-ai.png' : '/tiki-ui/meta-shortcut-ai.png',
      onClick: () => onOpenChat(),
    },
    {
      id: 'compare',
      label: 'Bàn Cân AI',
      img: isChristmas ? '/tiki-ui/shortcut-compare.png' : '/tiki-ui/meta-shortcut-compare.png',
      badge: compareCount > 0 ? `${compareCount}/3` : undefined,
      onClick: () => navigate('/compare'),
    },
    {
      id: 'voucher',
      label: 'Mã Giảm Giá',
      img: isChristmas ? '/tiki-ui/shortcut-voucher.png' : '/tiki-ui/meta-shortcut-voucher.png',
      onClick: () => onJumpToSection('mixi-vouchers'),
    },
    {
      id: 'women',
      label: 'Thời Trang Nữ',
      img: isChristmas ? '/tiki-ui/shortcut-women.png' : '/tiki-ui/meta-shortcut-women.png',
      onClick: () => onSelectDepartment('thoi-trang-nu'),
    },
    {
      id: 'beauty',
      label: 'Sắc Đẹp Mall',
      img: isChristmas ? '/tiki-ui/shortcut-beauty.png' : '/tiki-ui/meta-shortcut-beauty.png',
      onClick: () => onSelectDepartment('sac-dep'),
    },
  ];

  return (
    <div className="tiki-hero-stack">
      {/* 1. Dual Side-by-Side 16:9 Hero Banner Card */}
      <section
        className="tiki-hero-card xmas-frosted-card"
        aria-label="Chiến dịch và trải nghiệm nổi bật MIXI"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <ChristmasSectionFrostCap variant="hero" />
        <div className="tiki-dual-grid">
          {activePair.map((banner) => (
            <div
              key={banner.id}
              role="button"
              tabIndex={0}
              aria-label={banner.alt}
              className="tiki-banner is-fullart"
              onClick={banner.onClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  banner.onClick();
                }
              }}
            >
              <img
                src={banner.src}
                alt={banner.alt}
                className="tiki-banner-bg"
                loading={banner.eager ? 'eager' : 'lazy'}
              />
            </div>
          ))}
        </div>

        {/* Edge Carousel Navigation Arrows */}
        <button
          type="button"
          className="tiki-hero-nav is-prev"
          aria-label="Banner trước"
          onClick={() => setSlideIdx((prev) => (prev - 1 + totalSlides) % totalSlides)}
        >
          <CaretLeft size={18} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tiki-hero-nav is-next"
          aria-label="Banner tiếp theo"
          onClick={() => setSlideIdx((prev) => (prev + 1) % totalSlides)}
        >
          <CaretRight size={18} weight="bold" aria-hidden="true" />
        </button>

        {/* Bottom Tiki Horizontal Bar Pagination */}
        <div className="tiki-hero-dots" role="tablist" aria-label="Chọn bộ banner">
          {Array.from({ length: totalSlides }, (_, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={slideIdx === idx}
              aria-label={`Bộ banner ${idx + 1}`}
              className={`tiki-hero-dot ${slideIdx === idx ? 'is-active' : ''}`}
              onClick={() => setSlideIdx(idx)}
            />
          ))}
        </div>
      </section>

      {/* 2. Tiki 8-Icon Quick Shortcut Strip */}
      <section className="tiki-shortcut-card" aria-label="Lối tắt mua sắm nhanh">
        <div className="tiki-shortcut-grid">
          {shortcuts.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tiki-shortcut-item"
              onClick={item.onClick}
            >
              <span className={`tiki-shortcut-frame ${isChristmas ? 'is-badge-art' : 'is-clay-art'}`}>
                <img src={item.img} alt="" width={54} height={54} />
                {item.badge && <em className="tiki-shortcut-badge">{item.badge}</em>}
              </span>
              <span className="tiki-shortcut-label">{item.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
