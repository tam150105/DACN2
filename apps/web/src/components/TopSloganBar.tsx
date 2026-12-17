import { MegaphoneSimple } from '@phosphor-icons/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  fetchPublicPlatformConfig,
  type PublicPlatformTopSloganDto,
} from '../services/catalogApi';
import '../styles/top-slogan-bar.css';

const FALLBACK_SLOGAN: PublicPlatformTopSloganDto = {
  enabled: true,
  text: 'Freeship 100K cho đơn từ 99K, mua ngay không lo phí ship  •  MIXI Chính Hãng 100% — Đổi trả miễn phí 30 ngày  •  Kiểm duyệt đánh giá AI minh bạch',
  linkUrl: '/account?tab=vouchers',
  bgColor: '#eafbf1',
  textColor: '#0752c7',
  speedSeconds: 26,
};

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return true;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 155;
}

export function TopSloganBar({ preview }: { preview?: PublicPlatformTopSloganDto }) {
  const location = useLocation();
  const [slogan, setSlogan] = useState<PublicPlatformTopSloganDto | null>(preview ?? null);

  useEffect(() => {
    if (preview) {
      setSlogan(preview);
      return;
    }
    let alive = true;
    const load = () => {
      void fetchPublicPlatformConfig().then((cfg) => {
        if (!alive) return;
        setSlogan(cfg?.topSlogan ?? FALLBACK_SLOGAN);
      });
    };
    load();
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<PublicPlatformTopSloganDto>).detail;
      if (detail) setSlogan(detail);
      else load();
    };
    window.addEventListener('mixi-top-slogan-updated', onUpdated);
    return () => {
      alive = false;
      window.removeEventListener('mixi-top-slogan-updated', onUpdated);
    };
  }, [preview]);

  // Hide on admin, seller, auth, and embedded iframe preview pages
  if (!preview) {
    const path = location.pathname;
    if (
      path.startsWith('/admin') ||
      path.startsWith('/seller') ||
      path.startsWith('/try-on') ||
      ['/login', '/register', '/auth'].includes(path) ||
      (location.search.includes('design=1') && window.parent !== window)
    ) {
      return null;
    }
  }

  if (!slogan || !slogan.enabled || !slogan.text.trim()) {
    return null;
  }

  const speed = Math.min(60, Math.max(8, Number(slogan.speedSeconds) || 26));
  const segments = slogan.text
    .split(/\s*[•|]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const items = segments.length > 0 ? segments : [slogan.text.trim()];
  const lightBg = isLightHex(slogan.bgColor || '#eafbf1');

  const rawInk = (slogan.textColor || '#0752c7').trim();
  const safeInk = lightBg && rawInk.toLowerCase() === '#0a68ff' ? '#0752c7' : rawInk;

  const barStyle = {
    '--slogan-bg': slogan.bgColor || '#eafbf1',
    '--slogan-ink': safeInk,
    '--slogan-duration': `${speed}s`,
  } as CSSProperties;

  const trackContent = (
    <div className="top-slogan-track">
      {[0, 1].map((dup) => (
        <div key={dup} className="top-slogan-group" aria-hidden={dup === 1}>
          {items.map((item, idx) => (
            <span key={`${dup}-${idx}`} className="top-slogan-item">
              <MegaphoneSimple size={14} weight="fill" aria-hidden="true" />
              <span>{item}</span>
              <span className="top-slogan-dot" aria-hidden="true">·</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );

  const linkUrl = (slogan.linkUrl || '').trim();
  const isInternalLink = linkUrl.startsWith('/');
  const isExternalLink = /^https?:\/\//i.test(linkUrl);

  return (
    <div
      className={`top-slogan-bar ${lightBg ? 'is-light-bg' : 'is-dark-bg'} ${preview ? 'is-preview' : ''}`}
      style={barStyle}
      role="region"
      aria-label="Thông báo ưu đãi toàn sàn"
    >
      {!preview && isInternalLink ? (
        <Link to={linkUrl} className="top-slogan-link">
          {trackContent}
        </Link>
      ) : !preview && isExternalLink ? (
        <a href={linkUrl} target="_blank" rel="noreferrer" className="top-slogan-link">
          {trackContent}
        </a>
      ) : (
        <div className="top-slogan-link">{trackContent}</div>
      )}
    </div>
  );
}
