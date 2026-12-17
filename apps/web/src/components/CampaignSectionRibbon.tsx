import { useState } from 'react';
import { Flame, Lightning, Sparkle, Storefront, Ticket } from '@phosphor-icons/react';
import {
  CampaignBannerPlacement,
  CampaignSectionBannerDto,
  PlatformCampaignTheme,
} from '../services/campaignApi';

interface CampaignSectionRibbonProps {
  banner?: CampaignSectionBannerDto | null;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  placement: CampaignBannerPlacement;
  skin: PlatformCampaignTheme;
}

function defaultRibbonIcon(placement: CampaignBannerPlacement) {
  if (placement === 'VOUCHER_HEADER') return <Ticket size={20} weight="fill" aria-hidden="true" />;
  if (placement === 'FLASH_HEADER') return <Lightning size={20} weight="fill" aria-hidden="true" />;
  if (placement === 'BRANDS_HEADER') return <Storefront size={20} weight="fill" aria-hidden="true" />;
  if (placement === 'DEALS_HEADER') return <Flame size={20} weight="fill" aria-hidden="true" />;
  return <Sparkle size={20} weight="fill" aria-hidden="true" />;
}

/**
 * Renders a Shopee/Tiki-calibrated 3D graphic section header ribbon:
 * 1) Full-Art uploaded banner (when `banner.isFullArt` or no title text)
 * 2) 2K Nano Banana 3 graphic ribbon backplate with crisp centered Vietnamese typography
 * 3) Skin-matched pure-CSS 3D beveled ribbon fallback when no image is configured or on image error
 */
export function CampaignSectionRibbon({
  banner,
  fallbackTitle,
  fallbackSubtitle,
  placement,
  skin,
}: CampaignSectionRibbonProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const title = (banner?.title?.trim() || fallbackTitle).trim();
  const subtitle = (banner?.subtitle?.trim() || fallbackSubtitle || '').trim();
  const hasImage = Boolean(banner?.imageUrl?.trim()) && !imgFailed;

  if (hasImage && banner && (banner.isFullArt || !banner.title?.trim())) {
    return (
      <div className="camp-ribbon-wrap is-fullart">
        <img
          src={banner.imageUrl}
          alt={title}
          className="camp-ribbon-fullart-img"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  if (hasImage && banner) {
    return (
      <div className="camp-ribbon-wrap is-plate" data-skin={skin}>
        <div className="camp-ribbon-plate-stage">
          <img
            src={banner.imageUrl}
            alt=""
            aria-hidden="true"
            className="camp-ribbon-plate-bg"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
          <div className="camp-ribbon-plate-copy">
            <h2 className="camp-ribbon-plate-title">{title}</h2>
            {subtitle && <span className="camp-ribbon-plate-sub">{subtitle}</span>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="camp-ribbon-wrap is-css" data-skin={skin}>
      <div className="camp-ribbon-css-bar">
        <span className="camp-ribbon-css-chev" aria-hidden="true">&raquo;</span>
        <div className="camp-ribbon-css-core">
          <span className="camp-ribbon-css-icon">{defaultRibbonIcon(placement)}</span>
          <div className="camp-ribbon-css-text">
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        <span className="camp-ribbon-css-chev" aria-hidden="true">&laquo;</span>
      </div>
    </div>
  );
}
