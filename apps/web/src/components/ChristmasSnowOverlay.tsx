import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSeasonalPack } from '../context/SeasonalPackContext';

type FlakeKind = 0 | 1 | 2 | 3 | 4;
// 0 = Fernlike Stellar Dendrite (3-tier lacy feathers)
// 1 = Royal Hexagonal Crystal (double hex core + secondary spikes + diamond tips)
// 2 = Filigree Ice Blossom (delicate petal crystal + ice pearls)
// 3 = Frosted 8-Point Starlight (crystalline twinkle)
// 4 = Soft Depth-of-Field Bokeh Snow Puff

interface SnowParticle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  angle: number;
  spin: number;
  tumble: number;
  tumbleSpeed: number;
  alpha: number;
  depth: number; // 0.35 (far) -> 1.15 (near)
  kind: FlakeKind;
  warmTint: boolean;
}

const SPRITE_PX = 96;
const HALF = SPRITE_PX / 2;

function addHexagonPath(ctx: CanvasRenderingContext2D, r: number, rotation = 0) {
  for (let i = 0; i < 6; i += 1) {
    const a = rotation + (i * Math.PI) / 3;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function traceFernDendrite(ctx: CanvasRenderingContext2D, r: number) {
  // Inner crisp hexagonal plate
  addHexagonPath(ctx, r * 0.2, Math.PI / 6);

  // 6 symmetric fernlike dendritic arms with 3 tiers of delicate V-fronds
  for (let arm = 0; arm < 6; arm += 1) {
    const a = (arm * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);

    ctx.moveTo(cos * r * 0.16, sin * r * 0.16);
    ctx.lineTo(cos * r * 0.96, sin * r * 0.96);

    const tiers: ReadonlyArray<[number, number, number]> = [
      [0.36, 0.26, Math.PI / 3.1],
      [0.58, 0.29, Math.PI / 3.3],
      [0.78, 0.19, Math.PI / 3.5],
    ];

    for (const [pos, len, spread] of tiers) {
      const bx = cos * r * pos;
      const by = sin * r * pos;
      const bl = r * len;

      const aL = a - spread;
      const aR = a + spread;

      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(aL) * bl, by + Math.sin(aL) * bl);

      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(aR) * bl, by + Math.sin(aR) * bl);

      // Micro sub-barb on the middle tier for realistic fern dendrite filigree
      if (pos === 0.58) {
        const subLen = bl * 0.42;
        const mLx = bx + Math.cos(aL) * bl * 0.55;
        const mLy = by + Math.sin(aL) * bl * 0.55;
        ctx.moveTo(mLx, mLy);
        ctx.lineTo(mLx + Math.cos(a) * subLen, mLy + Math.sin(a) * subLen);

        const mRx = bx + Math.cos(aR) * bl * 0.55;
        const mRy = by + Math.sin(aR) * bl * 0.55;
        ctx.moveTo(mRx, mRy);
        ctx.lineTo(mRx + Math.cos(a) * subLen, mRy + Math.sin(a) * subLen);
      }
    }
  }
}

function traceRoyalHexCrystal(ctx: CanvasRenderingContext2D, r: number) {
  // Concentric royal hexagonal crystal rings
  addHexagonPath(ctx, r * 0.18, 0);
  addHexagonPath(ctx, r * 0.38, Math.PI / 6);

  for (let i = 0; i < 6; i += 1) {
    // Primary ornate axes with diamond spearhead tip
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const perpX = -sin;
    const perpY = cos;

    ctx.moveTo(cos * r * 0.18, sin * r * 0.18);
    ctx.lineTo(cos * r * 0.94, sin * r * 0.94);

    // Diamond crystal tip at outer end
    const tipBase = r * 0.72;
    const tipMid = r * 0.84;
    const tipEnd = r * 0.98;
    const w = r * 0.095;
    ctx.moveTo(cos * tipBase, sin * tipBase);
    ctx.lineTo(cos * tipMid + perpX * w, sin * tipMid + perpY * w);
    ctx.lineTo(cos * tipEnd, sin * tipEnd);
    ctx.lineTo(cos * tipMid - perpX * w, sin * tipMid - perpY * w);
    ctx.closePath();

    // Inner paired chevron wings
    const bx = cos * r * 0.52;
    const by = sin * r * 0.52;
    const bl = r * 0.25;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - Math.PI / 3.2) * bl, by + Math.sin(a - Math.PI / 3.2) * bl);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + Math.PI / 3.2) * bl, by + Math.sin(a + Math.PI / 3.2) * bl);

    // Secondary alternating shorter crystalline spikes (offset by 30 deg)
    const sa = a + Math.PI / 6;
    const sCos = Math.cos(sa);
    const sSin = Math.sin(sa);
    ctx.moveTo(sCos * r * 0.34, sSin * r * 0.34);
    ctx.lineTo(sCos * r * 0.62, sSin * r * 0.62);

    const sBx = sCos * r * 0.48;
    const sBy = sSin * r * 0.48;
    const sBl = r * 0.13;
    ctx.moveTo(sBx, sBy);
    ctx.lineTo(sBx + Math.cos(sa - Math.PI / 3.4) * sBl, sBy + Math.sin(sa - Math.PI / 3.4) * sBl);
    ctx.moveTo(sBx, sBy);
    ctx.lineTo(sBx + Math.cos(sa + Math.PI / 3.4) * sBl, sBy + Math.sin(sa + Math.PI / 3.4) * sBl);
  }
}

function traceFiligreeBlossom(ctx: CanvasRenderingContext2D, r: number) {
  addHexagonPath(ctx, r * 0.15, 0);

  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const perpX = -sin;
    const perpY = cos;

    // Delicate lacy petal loop along each axis
    const startX = cos * r * 0.16;
    const startY = sin * r * 0.16;
    const midX = cos * r * 0.56;
    const midY = sin * r * 0.56;
    const tipX = cos * r * 0.92;
    const tipY = sin * r * 0.92;
    const bulge = r * 0.19;

    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX + perpX * bulge, midY + perpY * bulge, tipX, tipY);
    ctx.quadraticCurveTo(midX - perpX * bulge, midY - perpY * bulge, startX, startY);

    // Fine central spine inside petal
    ctx.moveTo(startX, startY);
    ctx.lineTo(tipX, tipY);

    // Delicate cross-tick near outer edge
    const cX = cos * r * 0.72;
    const cY = sin * r * 0.72;
    ctx.moveTo(cX, cY);
    ctx.lineTo(cX + Math.cos(a - Math.PI / 3.2) * r * 0.16, cY + Math.sin(a - Math.PI / 3.2) * r * 0.16);
    ctx.moveTo(cX, cY);
    ctx.lineTo(cX + Math.cos(a + Math.PI / 3.2) * r * 0.16, cY + Math.sin(a + Math.PI / 3.2) * r * 0.16);
  }
}

function traceSparkleStar(ctx: CanvasRenderingContext2D, r: number) {
  // Crisp faceted 8-point crystalline frost star
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const rad = i % 4 === 0 ? r * 0.96 : i % 2 === 0 ? r * 0.58 : r * 0.18;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function renderCrystalSprite(
  kind: FlakeKind,
  isDark: boolean,
  warmTint: boolean,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = SPRITE_PX;
  off.height = SPRITE_PX;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  ctx.translate(HALF, HALF);
  const r = HALF - 8;

  // Kind 4: Soft velvety bokeh snow orb (depth-of-field puff)
  if (kind === 4) {
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.9);
    if (isDark) {
      if (warmTint) {
        grad.addColorStop(0, 'rgba(255, 251, 235, 0.96)');
        grad.addColorStop(0.35, 'rgba(253, 230, 138, 0.58)');
        grad.addColorStop(0.75, 'rgba(253, 230, 138, 0.12)');
        grad.addColorStop(1, 'rgba(253, 230, 138, 0)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(0.38, 'rgba(224, 242, 254, 0.56)');
        grad.addColorStop(0.76, 'rgba(186, 230, 253, 0.12)');
        grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      }
    } else {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.45, 'rgba(186, 230, 253, 0.72)');
      grad.addColorStop(0.78, 'rgba(96, 165, 250, 0.28)');
      grad.addColorStop(1, 'rgba(96, 165, 250, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fill();
    return off;
  }

  // Kind 3: Faceted crystalline starlight
  if (kind === 3) {
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.95);
    if (isDark) {
      halo.addColorStop(0, warmTint ? 'rgba(254, 243, 199, 0.55)' : 'rgba(224, 242, 254, 0.5)');
      halo.addColorStop(1, 'rgba(186, 230, 253, 0)');
    } else {
      halo.addColorStop(0, 'rgba(147, 197, 253, 0.45)');
      halo.addColorStop(1, 'rgba(147, 197, 253, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.fill();

    traceSparkleStar(ctx, r * 0.85);
    if (isDark) {
      ctx.fillStyle = warmTint ? 'rgba(255, 251, 235, 0.96)' : 'rgba(255, 255, 255, 0.96)';
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.62)';
      ctx.stroke();
    }
    return off;
  }

  // Kinds 0, 1, 2: Intricate filigree snowflakes rendered in 2 crystalline passes
  // (outer frosted glacier etch + razor-thin luminous white ice core)
  const drawGeometry = () => {
    ctx.beginPath();
    if (kind === 0) traceFernDendrite(ctx, r);
    else if (kind === 1) traceRoyalHexCrystal(ctx, r);
    else traceFiligreeBlossom(ctx, r);
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isDark) {
    // Pass 1: Soft glacial / champagne radiance under-stroke
    ctx.save();
    ctx.shadowColor = warmTint ? 'rgba(253, 230, 138, 0.72)' : 'rgba(125, 211, 252, 0.72)';
    ctx.shadowBlur = 7;
    ctx.strokeStyle = warmTint ? 'rgba(253, 230, 138, 0.48)' : 'rgba(186, 230, 253, 0.46)';
    ctx.lineWidth = 3.6;
    drawGeometry();
    ctx.stroke();
    ctx.restore();

    // Pass 2: Crisp diamond-white crystal filigree
    ctx.strokeStyle = warmTint ? 'rgba(255, 251, 235, 0.96)' : 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 1.75;
    drawGeometry();
    ctx.stroke();

    // Translucent ice-crystal center fill
    ctx.beginPath();
    addHexagonPath(ctx, r * 0.16, 0);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fill();
  } else {
    // Light Mode: Frosted white-ice crystal with refined sky-blue etch + subtle shadow
    // so every lacy branch reads clearly as delicate snow (never harsh blue sticks!)
    ctx.save();
    ctx.shadowColor = 'rgba(37, 99, 235, 0.24)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.66)';
    ctx.lineWidth = 3.8;
    drawGeometry();
    ctx.stroke();
    ctx.restore();

    // Pass 2: Crisp bright-white snow-crystal core highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 1.85;
    drawGeometry();
    ctx.stroke();

    // Ice-pearl center jewel
    ctx.beginPath();
    addHexagonPath(ctx, r * 0.16, 0);
    ctx.fillStyle = 'rgba(239, 246, 255, 0.92)';
    ctx.fill();
  }

  // Tiny crystalline frost pearls at the 6 outer tips for Kinds 1 & 2
  if (kind === 1 || kind === 2) {
    ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.92)' : 'rgba(147, 197, 253, 0.78)';
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return off;
}

function buildSpriteBank(isDark: boolean): {
  cool: HTMLCanvasElement[];
  warm: HTMLCanvasElement[];
} {
  const kinds: FlakeKind[] = [0, 1, 2, 3, 4];
  return {
    cool: kinds.map((k) => renderCrystalSprite(k, isDark, false)),
    warm: kinds.map((k) => renderCrystalSprite(k, isDark, true)),
  };
}

function createParticle(width: number, height: number, scatterY: boolean): SnowParticle {
  const roll = Math.random();
  // 42% soft bokeh puffs & stars in far/mid depth; 58% intricate lacy crystal snowflakes
  let kind: FlakeKind;
  let size: number;
  let speedY: number;
  let depth: number;
  let alpha: number;

  if (roll < 0.34) {
    // Far soft depth-of-field snow bokeh puff
    kind = 4;
    size = 5 + Math.random() * 5.5;
    speedY = 16 + Math.random() * 18;
    depth = 0.4;
    alpha = 0.45 + Math.random() * 0.3;
  } else if (roll < 0.46) {
    // Mid twinkling starlight frost
    kind = 3;
    size = 9 + Math.random() * 6;
    speedY = 22 + Math.random() * 18;
    depth = 0.6;
    alpha = 0.5 + Math.random() * 0.3;
  } else if (roll < 0.66) {
    // Fernlike stellar dendrite (mid-foreground)
    kind = 0;
    size = 15 + Math.random() * 11;
    speedY = 28 + Math.random() * 24;
    depth = 0.9;
    alpha = 0.62 + Math.random() * 0.28;
  } else if (roll < 0.84) {
    // Royal hexagonal crystal
    kind = 1;
    size = 14 + Math.random() * 12;
    speedY = 26 + Math.random() * 24;
    depth = 0.95;
    alpha = 0.6 + Math.random() * 0.28;
  } else {
    // Filigree ice blossom (hero crystal)
    kind = 2;
    size = 16 + Math.random() * 12;
    speedY = 30 + Math.random() * 22;
    depth = 1.05;
    alpha = 0.62 + Math.random() * 0.28;
  }

  return {
    x: Math.random() * width,
    y: scatterY ? Math.random() * height : -size - Math.random() * 48,
    size,
    speedY,
    speedX: (Math.random() - 0.5) * 12,
    swayAmp: 14 + Math.random() * 22,
    swayFreq: 0.45 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.48,
    tumble: Math.random() * Math.PI * 2,
    tumbleSpeed: 0.6 + Math.random() * 0.9,
    alpha,
    depth,
    kind,
    warmTint: Math.random() < 0.16,
  };
}

export function ChristmasSnowOverlay() {
  const { isChristmas, snowfallEnabled } = useSeasonalPack();
  const location = useLocation();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const path = location.pathname;
  const isHomeRoute = path === '/' || path === '/buyer/catalog';
  const isSuppressedRoute =
    path.startsWith('/admin') ||
    path.startsWith('/seller') ||
    (typeof window !== 'undefined' &&
      location.search.includes('design=1') &&
      window.parent !== window);

  const shouldRender = isChristmas && snowfallEnabled && !isSuppressedRoute;

  useEffect(() => {
    if (!shouldRender) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isDark = document.documentElement.dataset.theme === 'dark';
    let sprites = buildSpriteBank(isDark);

    const targetFlakeCount = () => {
      const mobile = width < 768;
      if (isHomeRoute) return mobile ? 30 : 62;
      return mobile ? 12 : 24;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const particles: SnowParticle[] = Array.from(
      { length: targetFlakeCount() },
      () => createParticle(width, height, true),
    );

    let windTarget = 0;
    let windCurrent = 0;

    const handlePointerMove = (ev: PointerEvent) => {
      if (width <= 0) return;
      const normalized = (ev.clientX / width) * 2 - 1;
      windTarget = Math.max(-1, Math.min(1, normalized)) * 26;
    };

    const handlePointerLeave = () => {
      windTarget = 0;
    };

    const themeObserver = new MutationObserver(() => {
      const nextDark = document.documentElement.dataset.theme === 'dark';
      if (nextDark !== isDark) {
        isDark = nextDark;
        sprites = buildSpriteBank(isDark);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) {
        lastTs = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      windCurrent += (windTarget - windCurrent) * Math.min(1, dt * 2.2);

      ctx.clearRect(0, 0, width, height);

      const routeAlphaScale = isHomeRoute ? 1 : 0.72;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const sway = Math.cos(elapsed * p.swayFreq + p.phase) * p.swayAmp;

        p.y += p.speedY * dt;
        p.x += (p.speedX + sway * 0.42 + windCurrent * p.depth) * dt;
        p.angle += p.spin * dt;
        p.tumble += p.tumbleSpeed * dt;

        if (p.y > height + p.size + 12) {
          particles[i] = createParticle(width, height, false);
          continue;
        }
        if (p.x < -p.size - 16) p.x = width + p.size + 10;
        if (p.x > width + p.size + 16) p.x = -p.size - 10;

        const bank = isDark && p.warmTint ? sprites.warm : sprites.cool;
        const sprite = bank[p.kind];
        const drawSize = p.size;
        const half = drawSize / 2;

        // Subtle shimmer + organic 3D flutter scale on lacy crystals
        const twinkle = p.kind === 3 ? 0.65 + 0.35 * Math.sin(elapsed * 2.8 + p.phase) : 1;
        ctx.globalAlpha = Math.min(0.95, p.alpha * routeAlphaScale * twinkle);

        if (p.kind === 4) {
          ctx.drawImage(sprite, p.x - half, p.y - half, drawSize, drawSize);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          const flutterX = 0.76 + 0.24 * Math.cos(p.tumble);
          ctx.scale(flutterX, 1);
          ctx.drawImage(sprite, -half, -half, drawSize, drawSize);
          ctx.restore();
        }
      }

      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [shouldRender, isHomeRoute]);

  if (!shouldRender) return null;

  return (
    <canvas
      ref={canvasRef}
      className="mixi-snow-canvas"
      aria-hidden="true"
    />
  );
}
