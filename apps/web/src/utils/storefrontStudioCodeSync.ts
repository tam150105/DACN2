import {
  SellerProductDto,
  StorefrontAtmosphereEffect,
  StorefrontBlockDto,
  StorefrontBlockType,
  StorefrontFontPreset,
  StorefrontMotionPreset,
  StorefrontPageStyleDto,
} from '../services/sellerApi';

export interface StorefrontStudioState {
  shopName: string;
  themeColor: string;
  logoUrl: string;
  coverUrl: string;
  pageStyle: StorefrontPageStyleDto;
  customCss: string;
  blocks: StorefrontBlockDto[];
}

function esc(val: string | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeHtmlFragmentClient(raw: string): string {
  if (!raw || !raw.trim()) return '';
  return raw
    .trim()
    .slice(0, 16000)
    .replace(
      /<\s*(script|iframe|object|embed|form|meta|link)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      '',
    )
    .replace(/<\s*(script|iframe|object|embed|form|meta|link)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:javascript|vbscript|data:text\/html)\s*:/gi, '#');
}

export function sanitizeScopedCssClient(raw: string): string {
  if (!raw || !raw.trim()) return '';
  const cleaned = raw.trim().slice(0, 16000);
  if (
    /<\s*\/?\s*(?:script|style|iframe|object|embed)\b|@import\b|expression\s*\(|javascript\s*:/i.test(
      cleaned,
    )
  ) {
    throw new Error('CSS chứa từ khóa bảo mật không được phép (@import, script, javascript:).');
  }
  return cleaned;
}

/**
 * Serializes the entire Storefront Studio state into a complete, clean, human-readable
 * HTML5 + CSS Storefront Page Source Document (`<!DOCTYPE html>...`) that shop owners
 * (or AI assistants) can read, edit, paste sections into, and round-trip back to the Visual Canvas!
 */
export function generateFullStorefrontHtmlDocument(
  state: StorefrontStudioState,
  products: SellerProductDto[],
): string {
  const { shopName, themeColor, logoUrl, coverUrl, pageStyle, customCss, blocks } = state;
  const byId = new Map(products.map((p) => [p.id, p]));

  const sectionMarkup = blocks
    .map((blk) => {
      const commonAttrs = `id="${esc(blk.id)}" data-block-type="${blk.type}" data-width="${blk.width ?? 'CONTENT'}" data-enabled="${blk.enabled !== false ? 'true' : 'false'}"`;

      if (blk.type === 'HERO_BANNER') {
        const slidesHtml = (blk.slides ?? [])
          .map(
            (sl) => `      <div class="sf-slide" data-image="${esc(sl.imageUrl)}" data-target-product="${esc(sl.targetProductId ?? '')}">
        <h2 class="sf-headline">${esc(sl.headline)}</h2>
        <p class="sf-caption">${esc(sl.caption)}</p>
        <span class="sf-cta">${esc(sl.ctaLabel || 'Khám phá ngay')}</span>
      </div>`,
          )
          .join('\n');
        return `    <!-- Banner Chiến Dịch Lớn -->
    <section class="sf-section sf-hero-banner" ${commonAttrs} data-title="${esc(blk.title)}">
${slidesHtml}
    </section>`;
      }

      if (blk.type === 'FLASH_DEAL') {
        const ids = (blk.productIds ?? []).join(',');
        return `    <!-- Khung Giờ Vàng Flash Deal Đếm Ngược -->
    <section class="sf-section sf-flash-deal" ${commonAttrs} data-ends-at="${esc(blk.endsAt ?? '')}" data-product-ids="${esc(ids)}" data-columns="${blk.columns ?? 4}">
      <h3 class="sf-title">${esc(blk.title || 'Flash Deal Giờ Vàng')}</h3>
      <p class="sf-subtitle">${esc(blk.discountHeadline || blk.subtitle || 'Ưu đãi giới hạn trong ngày')}</p>
    </section>`;
      }

      if (blk.type === 'PRODUCT_SPOTLIGHT') {
        const sp = blk.spotlightProductId ? byId.get(blk.spotlightProductId) : products[0];
        return `    <!-- Sản Phẩm Tâm Điểm (2 Cột Editorial) -->
    <section class="sf-section sf-spotlight" ${commonAttrs} data-product-id="${esc(blk.spotlightProductId ?? sp?.id ?? '')}" data-badge="${esc(blk.badgeText || 'SẢN PHẨM TÂM ĐIỂM')}" data-cta="${esc(blk.ctaLabel || 'Mua ngay')}">
      <h3 class="sf-title">${esc(blk.title || sp?.name || 'Sản Phẩm Tâm Điểm')}</h3>
      <p class="sf-subtitle">${esc(blk.customNote || blk.subtitle || sp?.description?.slice(0, 140) || '')}</p>
    </section>`;
      }

      if (blk.type === 'SHOP_THE_LOOK') {
        const pinsHtml = (blk.hotspots ?? [])
          .map(
            (pin) =>
              `      <button class="sf-look-pin" data-pin-id="${esc(pin.id)}" data-x="${pin.xPercent}" data-y="${pin.yPercent}" data-product-id="${esc(pin.productId)}" data-label="${esc(pin.label ?? '')}">${esc(pin.label || pin.productId)}</button>`,
          )
          .join('\n');
        return `    <!-- Phối Trọn Bộ / Shop The Look (Chấm Chạm Mua Hàng) -->
    <section class="sf-section sf-shop-the-look" ${commonAttrs} data-look-image="${esc(blk.lookImageUrl ?? '')}">
      <h3 class="sf-title">${esc(blk.title || 'Phối Trọn Bộ (Shop The Look)')}</h3>
      <p class="sf-subtitle">${esc(blk.subtitle || 'Chạm vào điểm đánh dấu trên ảnh để xem chi tiết sản phẩm')}</p>
${pinsHtml}
    </section>`;
      }

      if (blk.type === 'PROMO_HIGHLIGHT') {
        return `    <!-- Khối Mã Giảm Giá & Ưu Đãi -->
    <section class="sf-section sf-vouchers" ${commonAttrs}>
      <h3 class="sf-title">${esc(blk.title || 'Mã Giảm Giá & Ưu Đãi Của Shop')}</h3>
      <p class="sf-subtitle">${esc(blk.subtitle || 'Lưu mã để giảm trực tiếp khi thanh toán')}</p>
    </section>`;
      }

      if (blk.type === 'PRODUCT_COLLECTION') {
        const ids = (blk.productIds ?? []).join(',');
        return `    <!-- Kệ Trưng Bày Sản Phẩm -->
    <section class="sf-section sf-product-shelf" ${commonAttrs} data-mode="${blk.selectionMode ?? 'TOP_TRUSTED'}" data-product-ids="${esc(ids)}" data-limit="${blk.limit ?? 4}" data-columns="${blk.columns ?? 4}" data-display="${blk.displayStyle ?? 'GRID'}" data-card-style="${blk.cardStyle ?? 'ELEVATED'}">
      <h3 class="sf-title">${esc(blk.title || 'Bộ Sưu Tập Sản Phẩm')}</h3>
      <p class="sf-subtitle">${esc(blk.subtitle || '')}</p>
    </section>`;
      }

      if (blk.type === 'LOOKBOOK_GRID') {
        const tilesHtml = (blk.tiles ?? [])
          .map(
            (t) =>
              `      <div class="sf-tile" data-image="${esc(t.imageUrl)}" data-subcat="${esc(t.targetSubCategory ?? '')}">${esc(t.label)}</div>`,
          )
          .join('\n');
        return `    <!-- Lưới Danh Mục / Lookbook -->
    <section class="sf-section sf-lookbook" ${commonAttrs}>
      <h3 class="sf-title">${esc(blk.title || 'Khám Phá Theo Danh Mục')}</h3>
      <p class="sf-subtitle">${esc(blk.subtitle || '')}</p>
${tilesHtml}
    </section>`;
      }

      if (blk.type === 'BRAND_STORY') {
        const hlHtml = (blk.highlights ?? [])
          .map((h) => `        <li>${esc(h)}</li>`)
          .join('\n');
        return `    <!-- Câu Chuyện Thương Hiệu -->
    <section class="sf-section sf-brand-story" ${commonAttrs} data-story-image="${esc(blk.storyImageUrl ?? '')}">
      <h3 class="sf-title">${esc(blk.title || `Câu Chuyện ${shopName}`)}</h3>
      <p class="sf-story-body">${esc(blk.storyBody || '')}</p>
      <ul class="sf-highlights">
${hlHtml}
      </ul>
    </section>`;
      }

      if (blk.type === 'SEASONAL_CAMPAIGN') {
        const sc = blk.seasonalShowcase;
        return `    <!-- Kệ Chiến Dịch Đa Mùa 5 Tầng (DAC-46) -->
    <section class="sf-section sf-seasonal-campaign" ${commonAttrs} data-season="${esc(sc?.seasonKey || 'BLACK_FRIDAY')}" data-banner="${esc(sc?.heroBannerImageUrl ?? '')}">
      <h3 class="sf-title">${esc(sc?.campaignTitle || blk.title || 'Chiến Dịch Đa Mùa')}</h3>
      <p class="sf-subtitle">${esc(sc?.campaignSubtitle || blk.subtitle || '')}</p>
    </section>`;
      }

      // CUSTOM_HTML
      return `    <!-- Khối HTML Tùy Biến Của Chủ Shop (Vẫn kéo thả & sắp xếp được trên Canvas) -->
    <section class="sf-section sf-custom-html" ${commonAttrs} data-title="${esc(blk.title || 'Khối HTML tùy biến')}">
      ${blk.htmlContent || '<div style="padding:24px;text-align:center">Nội dung tùy biến</div>'}
    </section>`;
    })
    .join('\n\n');

  const marqueeMarkup = pageStyle.marqueeEnabled
    ? `  <!-- Thanh Chữ Chạy Nổi (2026 Kinetic Ticker) -->
  <div class="sf26-kinetic-ticker sf-marquee-bar" data-bg="${esc(pageStyle.marqueeBgColor || themeColor)}">
    ${esc(pageStyle.marqueeText || `${shopName.toUpperCase()} · 2026 OFFICIAL FLAGSHIP · BẢO CHỨNG CHÍNH HÃNG`)}
  </div>\n`
    : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${esc(shopName)} — 2026 Flagship Brand Storefront</title>
  <style id="storefront-2026-tokens">
    :root {
      /* 2026 Liquid-Glass & Bento Design Tokens */
      --shop-accent: ${themeColor};
      --sf-bg-color: ${pageStyle.backgroundColor};
      --sf-bg-gradient: ${pageStyle.backgroundGradient || 'none'};
      --sf-bg-image: ${pageStyle.backgroundImageUrl ? `url("${pageStyle.backgroundImageUrl}")` : 'none'};
      --sf-bg-overlay: ${pageStyle.backgroundOverlayOpacity ?? 24}%;
      --sf-surface-color: ${pageStyle.surfaceColor};
      --sf-corner-radius: ${pageStyle.cornerRadius}px;
      --sf-section-gap: ${pageStyle.sectionGap}px;
      --sf-side-padding: ${pageStyle.sidePadding}px;
      --sf-cover-height: ${pageStyle.coverHeight}px;
    }

${customCss.trim() ? `    ${customCss.trim().replace(/\n/g, '\n    ')}` : '    /* Viết CSS tùy biến chuẩn 2026 (ví dụ: .sf26-hero-headline, .sf26-bento-surface) tại đây */'}
  </style>
</head>
<body>
<div class="sf26-root sf-page-shell"
  data-content-width="${pageStyle.contentWidth}"
  data-font="${pageStyle.fontPreset ?? 'MODERN'}"
  data-glass="${pageStyle.glassmorphism ? 'true' : 'false'}"
  data-parallax="${pageStyle.backgroundParallax ? 'true' : 'false'}"
  data-atmosphere="${pageStyle.atmosphereEffect ?? 'NONE'}"
  data-motion="${pageStyle.motionPreset ?? 'REVEAL_FLOAT'}"
>
${marqueeMarkup}  <!-- Floating Liquid-Glass Capsule Dock & Brand Identity -->
  <header class="sf26-dock sf-mall-header" data-logo="${esc(logoUrl)}" data-cover="${esc(coverUrl)}">
    <h1>${esc(shopName)}</h1>
  </header>

  <!-- 2026 Flagship Stage Stack (Sửa trực tiếp hoặc dán thêm <section> đều tự động đồng bộ 2 chiều với Canvas!) -->
  <main class="sf26-stage-stack sf-main-blocks">
${sectionMarkup}
  </main>
</div>
</body>
</html>`;
}

const KNOWN_TYPES = new Set<StorefrontBlockType>([
  'HERO_BANNER',
  'PRODUCT_COLLECTION',
  'LOOKBOOK_GRID',
  'PROMO_HIGHLIGHT',
  'BRAND_STORY',
  'PRODUCT_SPOTLIGHT',
  'SHOP_THE_LOOK',
  'FLASH_DEAL',
  'CUSTOM_HTML',
]);

/**
 * 2-Way Round-Trip Hydrator: Parses edited Full Storefront HTML5 + CSS source back into
 * `StorefrontStudioState` so EVERY section (including newly pasted custom HTML `<section>`s!)
 * remains 100% draggable, clickable, and editable inside the Full-Screen Visual Studio!
 */
export function parseFullStorefrontHtmlDocument(
  source: string,
  prev: StorefrontStudioState,
): StorefrontStudioState {
  if (!source || !source.trim()) {
    throw new Error('Mã nguồn trang chủ đang để trống.');
  }

  const doc = new DOMParser().parseFromString(source, 'text/html');
  const nextStyle: StorefrontPageStyleDto = { ...prev.pageStyle };
  let nextThemeColor = prev.themeColor;
  let nextLogo = prev.logoUrl;
  let nextCover = prev.coverUrl;
  let nextCustomCss = prev.customCss;

  // 1. Parse <style> tokens + custom CSS rules
  const styleTags = Array.from(doc.querySelectorAll('style'));
  if (styleTags.length > 0) {
    const rawCss = styleTags.map((s) => s.textContent ?? '').join('\n');
    const grabVar = (name: string): string | null => {
      const m = new RegExp(`${name}\\s*:\\s*([^;\\n}]+)`, 'i').exec(rawCss);
      return m ? m[1].trim() : null;
    };

    const accent = grabVar('--shop-accent');
    if (accent && /^#[0-9a-fA-F]{3,8}$/.test(accent)) nextThemeColor = accent;

    const bgCol = grabVar('--sf-bg-color');
    if (bgCol && /^#[0-9a-fA-F]{3,8}$/.test(bgCol)) nextStyle.backgroundColor = bgCol;

    const bgGrad = grabVar('--sf-bg-gradient');
    if (bgGrad !== null) nextStyle.backgroundGradient = bgGrad === 'none' ? '' : bgGrad;

    const bgImg = grabVar('--sf-bg-image');
    if (bgImg !== null) {
      const urlMatch = /url\(\s*["']?([^"')]+)["']?\s*\)/i.exec(bgImg);
      nextStyle.backgroundImageUrl = urlMatch ? urlMatch[1].trim() : '';
    }

    const overlayVal = grabVar('--sf-bg-overlay');
    if (overlayVal) {
      const n = parseInt(overlayVal, 10);
      if (Number.isFinite(n)) nextStyle.backgroundOverlayOpacity = Math.max(0, Math.min(85, n));
    }

    const surfCol = grabVar('--sf-surface-color');
    if (surfCol && /^#[0-9a-fA-F]{3,8}$/.test(surfCol)) nextStyle.surfaceColor = surfCol;

    const rad = grabVar('--sf-corner-radius');
    if (rad) {
      const n = parseInt(rad, 10);
      if (Number.isFinite(n)) nextStyle.cornerRadius = Math.max(0, Math.min(48, n));
    }

    const gap = grabVar('--sf-section-gap');
    if (gap) {
      const n = parseInt(gap, 10);
      if (Number.isFinite(n)) nextStyle.sectionGap = Math.max(8, Math.min(96, n));
    }

    const pad = grabVar('--sf-side-padding');
    if (pad) {
      const n = parseInt(pad, 10);
      if (Number.isFinite(n)) nextStyle.sidePadding = Math.max(0, Math.min(96, n));
    }

    const covH = grabVar('--sf-cover-height');
    if (covH) {
      const n = parseInt(covH, 10);
      if (Number.isFinite(n)) nextStyle.coverHeight = Math.max(90, Math.min(440, n));
    }

    // Strip the `:root { ... }` block to keep pure user custom CSS
    const strippedRoot = rawCss
      .replace(/:root\s*\{[\s\S]*?\}/i, '')
      .replace(/\/\*\s*(?:Thêm CSS tùy chỉnh|Viết CSS tùy biến)[\s\S]*?\*\//g, '')
      .trim();
    nextCustomCss = sanitizeScopedCssClient(strippedRoot);
  }

  // 2. Parse `.sf-page-shell` data attributes
  const shell = doc.querySelector('.sf-page-shell') || doc.body;
  const cw = shell.getAttribute('data-content-width');
  if (cw && ['COMPACT', 'STANDARD', 'WIDE', 'FULL'].includes(cw)) {
    nextStyle.contentWidth = cw as StorefrontPageStyleDto['contentWidth'];
  }
  const fp = shell.getAttribute('data-font');
  if (fp && ['MODERN', 'LUXURY_SERIF', 'STREETWEAR', 'SOFT_BEAUTY'].includes(fp)) {
    nextStyle.fontPreset = fp as StorefrontFontPreset;
  }
  if (shell.hasAttribute('data-glass')) {
    nextStyle.glassmorphism = shell.getAttribute('data-glass') === 'true';
  }
  if (shell.hasAttribute('data-parallax')) {
    nextStyle.backgroundParallax = shell.getAttribute('data-parallax') === 'true';
  }
  const atm = shell.getAttribute('data-atmosphere');
  if (atm && ['NONE', 'SNOW', 'SAKURA_TET', 'SPARKLE', 'AURORA'].includes(atm)) {
    nextStyle.atmosphereEffect = atm as StorefrontAtmosphereEffect;
  }
  const mot = shell.getAttribute('data-motion');
  if (mot && ['NONE', 'REVEAL_FLOAT', 'SHIMMER_GLOW'].includes(mot)) {
    nextStyle.motionPreset = mot as StorefrontMotionPreset;
  }

  // 3. Parse Marquee & Header
  const marqueeEl = doc.querySelector('.sf-marquee-bar');
  if (marqueeEl) {
    nextStyle.marqueeEnabled = true;
    nextStyle.marqueeText = (marqueeEl.textContent ?? '').trim();
    const mbg = marqueeEl.getAttribute('data-bg');
    if (mbg) nextStyle.marqueeBgColor = mbg;
  } else if (doc.querySelector('.sf-page-shell')) {
    nextStyle.marqueeEnabled = false;
  }

  const headerEl = doc.querySelector('header.sf-mall-header');
  if (headerEl) {
    if (headerEl.hasAttribute('data-logo')) nextLogo = headerEl.getAttribute('data-logo') ?? '';
    if (headerEl.hasAttribute('data-cover')) nextCover = headerEl.getAttribute('data-cover') ?? '';
  }

  // 4. Parse `<section>` blocks in exact DOM order (converting unknown sections into draggable `CUSTOM_HTML`!)
  const mainContainer = doc.querySelector('main.sf-main-blocks') || shell;
  const sectionNodes = Array.from(mainContainer.querySelectorAll(':scope > section, :scope > div.sf-custom-section'));

  // If user pasted raw HTML snippet without `<section>` wrappers, wrap whole body as 1 custom section + existing blocks
  if (sectionNodes.length === 0 && !doc.querySelector('.sf-page-shell')) {
    const customBlock: StorefrontBlockDto = {
      id: `blk-custom-${Date.now().toString().slice(-4)}`,
      type: 'CUSTOM_HTML',
      enabled: true,
      title: 'Khối HTML mới thêm',
      width: 'CONTENT',
      htmlContent: sanitizeHtmlFragmentClient(doc.body.innerHTML),
    };
    return {
      ...prev,
      themeColor: nextThemeColor,
      logoUrl: nextLogo,
      coverUrl: nextCover,
      pageStyle: nextStyle,
      customCss: nextCustomCss,
      blocks: [...prev.blocks, customBlock].slice(0, 8),
    };
  }

  const prevById = new Map(prev.blocks.map((b) => [b.id, b]));
  const parsedBlocks: StorefrontBlockDto[] = sectionNodes.slice(0, 8).map((sec, idx) => {
    const rawType = (sec.getAttribute('data-block-type') || '').toUpperCase() as StorefrontBlockType;
    const id = sec.getAttribute('id')?.trim() || `blk-sec-${idx + 1}-${Date.now().toString().slice(-3)}`;
    const existing = prevById.get(id);
    const enabled = sec.getAttribute('data-enabled') !== 'false';
    const width = sec.getAttribute('data-width') === 'FULL' ? 'FULL' : 'CONTENT';
    const headingText =
      sec.querySelector('.sf-title, h2, h3')?.textContent?.trim() ||
      sec.getAttribute('data-title') ||
      existing?.title ||
      '';
    const subText =
      sec.querySelector('.sf-subtitle, p')?.textContent?.trim() ||
      existing?.subtitle ||
      '';

    if (!KNOWN_TYPES.has(rawType) || rawType === 'CUSTOM_HTML') {
      return {
        id,
        type: 'CUSTOM_HTML',
        enabled,
        width,
        title: sec.getAttribute('data-title') || headingText || `Khối tùy biến ${idx + 1}`,
        htmlContent: sanitizeHtmlFragmentClient(sec.innerHTML),
      };
    }

    if (rawType === 'HERO_BANNER') {
      const slideEls = Array.from(sec.querySelectorAll('.sf-slide'));
      const slides =
        slideEls.length > 0
          ? slideEls.map((sl, sIdx) => ({
              imageUrl:
                sl.getAttribute('data-image') ||
                existing?.slides?.[sIdx]?.imageUrl ||
                prev.coverUrl,
              headline:
                sl.querySelector('.sf-headline, h2')?.textContent?.trim() ||
                existing?.slides?.[sIdx]?.headline ||
                headingText,
              caption:
                sl.querySelector('.sf-caption, p')?.textContent?.trim() ||
                existing?.slides?.[sIdx]?.caption ||
                '',
              ctaLabel:
                sl.querySelector('.sf-cta')?.textContent?.trim() ||
                existing?.slides?.[sIdx]?.ctaLabel ||
                'Khám phá ngay',
              targetProductId:
                sl.getAttribute('data-target-product') ||
                existing?.slides?.[sIdx]?.targetProductId ||
                null,
            }))
          : existing?.slides ?? [];
      return {
        ...existing,
        id,
        type: 'HERO_BANNER',
        enabled,
        width,
        title: sec.getAttribute('data-title') || headingText,
        slides,
      };
    }

    if (rawType === 'SHOP_THE_LOOK') {
      const pinEls = Array.from(sec.querySelectorAll('.sf-look-pin'));
      const hotspots =
        pinEls.length > 0
          ? pinEls.map((pEl, pIdx) => ({
              id: pEl.getAttribute('data-pin-id') || `pin-${pIdx + 1}`,
              xPercent: Number(pEl.getAttribute('data-x') ?? 40),
              yPercent: Number(pEl.getAttribute('data-y') ?? 50),
              productId: pEl.getAttribute('data-product-id') || '',
              label: pEl.getAttribute('data-label') || pEl.textContent?.trim() || '',
            }))
          : existing?.hotspots ?? [];
      return {
        ...existing,
        id,
        type: 'SHOP_THE_LOOK',
        enabled,
        width,
        title: headingText,
        subtitle: subText,
        lookImageUrl: sec.getAttribute('data-look-image') || existing?.lookImageUrl || '',
        hotspots,
      };
    }

    if (rawType === 'PRODUCT_SPOTLIGHT') {
      return {
        ...existing,
        id,
        type: 'PRODUCT_SPOTLIGHT',
        enabled,
        width,
        title: headingText,
        customNote: subText,
        spotlightProductId:
          sec.getAttribute('data-product-id') || existing?.spotlightProductId || null,
        badgeText: sec.getAttribute('data-badge') || existing?.badgeText || 'TÂM ĐIỂM',
        ctaLabel: sec.getAttribute('data-cta') || existing?.ctaLabel || 'Mua ngay',
      };
    }

    if (rawType === 'FLASH_DEAL') {
      const rawIds = sec.getAttribute('data-product-ids');
      const productIds = rawIds
        ? rawIds.split(',').map((s) => s.trim()).filter(Boolean)
        : existing?.productIds ?? [];
      return {
        ...existing,
        id,
        type: 'FLASH_DEAL',
        enabled,
        width,
        title: headingText,
        discountHeadline: subText,
        endsAt: sec.getAttribute('data-ends-at') || existing?.endsAt || null,
        productIds,
        columns: (Number(sec.getAttribute('data-columns')) as 2 | 3 | 4) || 4,
      };
    }

    if (rawType === 'PRODUCT_COLLECTION') {
      const rawIds = sec.getAttribute('data-product-ids');
      const productIds = rawIds
        ? rawIds.split(',').map((s) => s.trim()).filter(Boolean)
        : existing?.productIds ?? [];
      const cols = Number(sec.getAttribute('data-columns'));
      return {
        ...existing,
        id,
        type: 'PRODUCT_COLLECTION',
        enabled,
        width,
        title: headingText,
        subtitle: subText,
        selectionMode:
          (sec.getAttribute('data-mode') as StorefrontBlockDto['selectionMode']) ||
          existing?.selectionMode ||
          'TOP_TRUSTED',
        productIds,
        limit: Number(sec.getAttribute('data-limit')) || existing?.limit || 4,
        columns: cols === 2 || cols === 3 || cols === 4 ? cols : existing?.columns ?? 4,
        displayStyle:
          sec.getAttribute('data-display') === 'CAROUSEL' ? 'CAROUSEL' : 'GRID',
        cardStyle:
          (sec.getAttribute('data-card-style') as StorefrontBlockDto['cardStyle']) ||
          existing?.cardStyle ||
          'ELEVATED',
      };
    }

    if (rawType === 'LOOKBOOK_GRID') {
      const tileEls = Array.from(sec.querySelectorAll('.sf-tile'));
      const tiles =
        tileEls.length > 0
          ? tileEls.map((tEl) => ({
              imageUrl: tEl.getAttribute('data-image') || '',
              label: tEl.textContent?.trim() || 'Bộ sưu tập',
              targetSubCategory: tEl.getAttribute('data-subcat') || null,
            }))
          : existing?.tiles ?? [];
      return {
        ...existing,
        id,
        type: 'LOOKBOOK_GRID',
        enabled,
        width,
        title: headingText,
        subtitle: subText,
        tiles,
      };
    }

    if (rawType === 'BRAND_STORY') {
      const hlEls = Array.from(sec.querySelectorAll('.sf-highlights li'));
      return {
        ...existing,
        id,
        type: 'BRAND_STORY',
        enabled,
        width,
        title: headingText,
        storyImageUrl: sec.getAttribute('data-story-image') || existing?.storyImageUrl || '',
        storyBody:
          sec.querySelector('.sf-story-body, p')?.textContent?.trim() ||
          existing?.storyBody ||
          '',
        highlights:
          hlEls.length > 0
            ? hlEls.map((li) => li.textContent?.trim() || '').filter(Boolean)
            : existing?.highlights ?? [],
      };
    }

    if (rawType === 'SEASONAL_CAMPAIGN') {
      const prevSc = existing?.seasonalShowcase;
      const bannerAttr = sec.getAttribute('data-banner');
      return {
        ...existing,
        id,
        type: 'SEASONAL_CAMPAIGN',
        enabled,
        width,
        title: headingText,
        subtitle: subText,
        ...(prevSc
          ? {
              seasonalShowcase: {
                ...prevSc,
                campaignTitle: headingText || prevSc.campaignTitle,
                campaignSubtitle: subText || prevSc.campaignSubtitle,
                ...(bannerAttr !== null ? { heroBannerImageUrl: bannerAttr || null } : {}),
              },
            }
          : {}),
      };
    }

    // PROMO_HIGHLIGHT
    return {
      ...existing,
      id,
      type: 'PROMO_HIGHLIGHT',
      enabled,
      width,
      title: headingText,
      subtitle: subText,
    };
  });

  return {
    ...prev,
    themeColor: nextThemeColor,
    logoUrl: nextLogo,
    coverUrl: nextCover,
    pageStyle: nextStyle,
    customCss: nextCustomCss,
    blocks: parsedBlocks.length > 0 ? parsedBlocks : prev.blocks,
  };
}
