import { ChangeEvent, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSeasonalPack } from '../context/SeasonalPackContext';
import {
  ArrowUp,
  ArrowUpLeft,
  ArrowSquareOut,
  ArrowsOutSimple,
  CaretDown,
  CaretUp,
  Check,
  DownloadSimple,
  Globe,
  Image as ImageIcon,
  LockSimple,
  Plus,
  Scales,
  ShieldCheck,
  ShieldWarning,
  ShoppingCartSimple,
  Sparkle,
  Star,
  Storefront,
  Trash,
  TShirt,
  UserFocus,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  CardVariantOptionDto,
  CATEGORY_FALLBACK_IMAGES,
  fetchPublicCatalog,
  formatVnd,
  getProductImageUrl,
  HarnessChatReply,
  HarnessContextScope,
  OPEN_TRYON_EVENT,
  OpenTryOnEventDetail,
  ProductCategory,
  PublicProductDto,
  PublicShopDto,
  RecommendedProductCardDto,
  requestBuyerVirtualTryOn,
  sendBuyerVisualHarnessChat,
  streamBuyerHarnessChat,
  TryOnRackItem,
  VirtualTryOnGender,
  VirtualTryOnMode,
  VirtualTryOnResultDto,
  VirtualTryOnScene,
  VisualDetectionDto,
} from '../services/catalogApi';
import '../styles/buyer-ai-chat.css';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant' | 'error';
  text: string;
  imagePreviewUrl?: string;
  visualDetection?: VisualDetectionDto | null;
  meta?: HarnessChatReply;
  isStreaming?: boolean;
}

const CHAT_STORAGE_PREFIX = 'dacn2_ai_chat_history_v3_';
const SESSION_STORAGE_PREFIX = 'dacn2_ai_session_v3_';

const TRYON_SCENES: Array<{ code: VirtualTryOnScene; label: string }> = [
  { code: 'STUDIO', label: 'Studio' },
  { code: 'STREET', label: 'Dạo phố' },
  { code: 'CAFE', label: 'Quán cafe' },
  { code: 'OFFICE', label: 'Công sở' },
  { code: 'PARTY', label: 'Tiệc · Noel' },
  { code: 'BEACH', label: 'Phố biển' },
];

const TRYON_GENDERS: Array<{
  code: VirtualTryOnGender;
  label: string;
  defaultHeight: number;
  defaultWeight: number;
}> = [
  { code: 'MALE', label: 'Nam', defaultHeight: 173, defaultWeight: 65 },
  { code: 'FEMALE', label: 'Nữ', defaultHeight: 160, defaultWeight: 49 },
  { code: 'UNISEX', label: 'Unisex', defaultHeight: 170, defaultWeight: 60 },
];

function sceneLabelVi(scene: string): string {
  return TRYON_SCENES.find((s) => s.code === scene)?.label ?? 'Studio';
}

function tryOnModeLabelVi(mode: string, usedPersonal: boolean): string {
  if (mode === 'COMPARE_AB') return 'So sánh mặc thử A vs B';
  if (usedPersonal || mode === 'PERSONAL') return 'Thử lên ảnh của bạn';
  return 'Phối bộ mặc thử AI';
}

interface ActiveTryOnJob {
  mode: VirtualTryOnMode;
  scene: VirtualTryOnScene;
  gender: VirtualTryOnGender;
  heightCm: number;
  weightKg: number;
  items: TryOnRackItem[];
  personPreviewUrl?: string | null;
  startedAt: number;
}

const TRYON_WAITING_TIPS: string[] = [
  'Nano Banana 2.1 đang khóa màu vải, độ wash & chi tiết logo từ ảnh gốc trên sàn.',
  'Xong ảnh bạn có thể bấm 1 chạm để đổi ngay bối cảnh: Dạo phố, Phố biển hoặc Quán cafe.',
  'Mẹo: Bấm thẳng vào ảnh thành phẩm để mở chế độ phóng to soi rõ form dáng & đường may.',
  'Ảnh cá nhân (nếu tải lên) chỉ xử lý tạm trên RAM và tự hủy ngay sau khi dựng xong.',
  'Chế độ So sánh A vs B giữ nguyên cùng 1 dáng người giúp bạn chốt mẫu cực nhanh.',
];

function inferTryOnJobFromChatText(
  text: string,
  personPreviewUrl: string | null,
  fallbackItems: TryOnRackItem[],
): ActiveTryOnJob {
  const low = text.toLowerCase();
  const isCompare = /(so sánh|\bvs\b|2 mẫu|hai mẫu|song song)/i.test(low);
  const scene: VirtualTryOnScene = /(biển|resort|du lịch|mùa hè)/i.test(low)
    ? 'BEACH'
    : /(cafe|cà phê|coffee|quán)/i.test(low)
      ? 'CAFE'
      : /(dạo phố|đi chơi|street|ra phố)/i.test(low)
        ? 'STREET'
        : 'STUDIO';
  const gender: VirtualTryOnGender = /(nữ|bạn gái|chị|nàng)/i.test(low)
    ? 'FEMALE'
    : /(nam|bạn trai|anh)/i.test(low)
      ? 'MALE'
      : 'UNISEX';
  return {
    mode: isCompare ? 'COMPARE_AB' : personPreviewUrl ? 'PERSONAL' : 'OUTFIT',
    scene,
    gender,
    heightCm: gender === 'FEMALE' ? 160 : gender === 'MALE' ? 173 : 170,
    weightKg: gender === 'FEMALE' ? 49 : gender === 'MALE' ? 65 : 60,
    items: fallbackItems.slice(0, isCompare ? 2 : 3),
    personPreviewUrl,
    startedAt: Date.now(),
  };
}

function TryOnLoadingStage({ job }: { job: ActiveTryOnJob }) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [tipOffset, setTipOffset] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - job.startedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [job.startedAt]);

  const elapsedSec = elapsedMs / 1000;
  // Smooth decelerating curve: reaches ~94% around 24s without awkwardly stalling at 99%
  const progressPct = Math.min(
    95,
    Math.round(
      elapsedSec <= 4
        ? 8 + (elapsedSec / 4) * 22
        : elapsedSec <= 11
          ? 30 + ((elapsedSec - 4) / 7) * 32
          : elapsedSec <= 18
            ? 62 + ((elapsedSec - 11) / 7) * 22
            : 84 + 11 * (1 - Math.exp(-(elapsedSec - 18) / 9)),
    ),
  );

  const activeStepIdx =
    elapsedSec < 4 ? 0 : elapsedSec < 10 ? 1 : elapsedSec < 16 ? 2 : 3;

  const autoTipIdx = Math.floor(elapsedSec / 4.6);
  const tipIndex = (autoTipIdx + tipOffset) % TRYON_WAITING_TIPS.length;
  const formattedClock = `00:${String(Math.floor(elapsedSec)).padStart(2, '0')}s`;

  const steps = [
    'Quét chất vải, màu wash & chi tiết logo sản phẩm gốc',
    job.personPreviewUrl || job.mode === 'PERSONAL'
      ? 'Bảo toàn khuôn mặt & vóc dáng ảnh của bạn trên RAM'
      : `Dựng tỷ lệ vóc dáng (${job.heightCm}cm · ${job.weightKg}kg) & tư thế tự nhiên`,
    `Phối nếp gấp vải & ánh sáng bối cảnh ${sceneLabelVi(job.scene)}`,
    'Hoàn thiện ảnh lookbook sắc nét & đối chiếu size phù hợp',
  ];

  const isCompare = job.mode === 'COMPARE_AB';
  const showThumbs = job.items.slice(0, isCompare ? 2 : 3);

  return (
    <div
      className="ai-vto-loading-card"
      role="status"
      aria-live="polite"
      aria-label="Đang tạo ảnh mặc thử AI"
    >
      <div className={`ai-vto-stage-canvas ${isCompare ? 'is-compare' : ''}`}>
        {/* Breathing soft aurora mesh + tailoring dot grid */}
        <div className="ai-vto-aurora-bg" aria-hidden="true" />
        <div className="ai-vto-tailor-grid" aria-hidden="true" />

        {/* Editorial camera viewfinder corners */}
        <span className="ai-vto-corner is-tl" aria-hidden="true" />
        <span className="ai-vto-corner is-tr" aria-hidden="true" />
        <span className="ai-vto-corner is-bl" aria-hidden="true" />
        <span className="ai-vto-corner is-br" aria-hidden="true" />

        {/* Floating optical scanline beam */}
        <div className="ai-vto-scan-beam" aria-hidden="true" />

        {/* Subtle ambient sparkle particles */}
        <span className="ai-vto-spark s1" aria-hidden="true" />
        <span className="ai-vto-spark s2" aria-hidden="true" />
        <span className="ai-vto-spark s3" aria-hidden="true" />
        <span className="ai-vto-spark s4" aria-hidden="true" />

        {/* Top HUD Bar */}
        <div className="ai-vto-stage-hud">
          <span className="ai-vto-hud-pill">
            <span className="ai-vto-live-dot" aria-hidden="true" />
            <span>AI Atelier · Nano Banana 2.1</span>
          </span>
          <span className="ai-vto-hud-clock">{formattedClock}</span>
        </div>

        {/* Center Visual Theater */}
        {isCompare ? (
          <div className="ai-vto-stage-compare-duel">
            <div className="ai-vto-duel-slot">
              <span className="ai-vto-duel-letter">A</span>
              {showThumbs[0]?.imageUrl ? (
                <img
                  src={showThumbs[0].imageUrl}
                  alt={showThumbs[0].name}
                  className="ai-vto-float-thumb is-delay-1"
                />
              ) : (
                <div className="ai-vto-thumb-placeholder">
                  <TShirt size={24} weight="duotone" />
                </div>
              )}
              <span className="ai-vto-duel-name">
                {showThumbs[0]?.name || 'Mẫu A'}
              </span>
            </div>

            <div className="ai-vto-duel-vs" aria-hidden="true">
              <span>VS</span>
            </div>

            <div className="ai-vto-duel-slot">
              <span className="ai-vto-duel-letter">B</span>
              {showThumbs[1]?.imageUrl ? (
                <img
                  src={showThumbs[1].imageUrl}
                  alt={showThumbs[1].name}
                  className="ai-vto-float-thumb is-delay-2"
                />
              ) : (
                <div className="ai-vto-thumb-placeholder">
                  <TShirt size={24} weight="duotone" />
                </div>
              )}
              <span className="ai-vto-duel-name">
                {showThumbs[1]?.name || 'Mẫu B'}
              </span>
            </div>
          </div>
        ) : (
          <div className="ai-vto-stage-atelier-center">
            {/* Minimalist editorial garment/lookbook outline */}
            <div className="ai-vto-silhouette-ring" aria-hidden="true">
              <svg
                viewBox="0 0 120 140"
                className="ai-vto-silhouette-svg"
                fill="none"
              >
                <defs>
                  <linearGradient id="vtoStrokeGrad" x1="0" y1="0" x2="120" y2="140">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
                    <stop offset="50%" stopColor="#2563eb" stopOpacity="0.75" />
                    <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.7" />
                  </linearGradient>
                </defs>
                {/* Stylist hanger + editorial figure contour */}
                <path
                  d="M60 14 C60 9, 66 9, 66 14 C66 18, 60 19, 60 23 L32 38 C28 40, 30 45, 34 45 L86 45 C90 45, 92 40, 88 38 L60 23"
                  stroke="url(#vtoStrokeGrad)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M36 46 L26 76 L39 81 L43 60 L41 124 L56 124 L60 88 L64 124 L79 124 L77 60 L81 81 L94 76 L84 46"
                  stroke="url(#vtoStrokeGrad)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="4 4"
                />
              </svg>
            </div>

            {/* Floating real product cards + optional personal photo */}
            <div className="ai-vto-float-cluster">
              {job.personPreviewUrl && (
                <div className="ai-vto-float-chip is-person is-delay-0">
                  <img src={job.personPreviewUrl} alt="Ảnh của bạn" />
                  <span>
                    <LockSimple size={10} weight="fill" aria-hidden="true" /> Bạn
                  </span>
                </div>
              )}
              {showThumbs.map((item, idx) => (
                <div
                  key={item.id}
                  className={`ai-vto-float-chip is-delay-${idx + 1} ${activeStepIdx === 0 ? 'is-scanning' : ''}`}
                >
                  <img
                    src={item.imageUrl || CATEGORY_FALLBACK_IMAGES.FASHION}
                    alt={item.name}
                  />
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom scene & body meta strip inside canvas */}
        <div className="ai-vto-stage-meta-pill">
          <Sparkle size={12} weight="fill" aria-hidden="true" />
          <span>
            {tryOnModeLabelVi(job.mode, Boolean(job.personPreviewUrl))} ·{' '}
            {sceneLabelVi(job.scene)}
          </span>
        </div>
      </div>

      {/* Smooth Progress Bar */}
      <div className="ai-vto-progress-head">
        <span className="ai-vto-progress-title">
          {steps[activeStepIdx]}
        </span>
        <strong className="ai-vto-progress-pct">{progressPct}%</strong>
      </div>
      <div className="ai-vto-progress-track" aria-hidden="true">
        <div
          className="ai-vto-progress-fill"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* 4-Stage Pipeline Checklist */}
      <ol className="ai-vto-stage-steps">
        {steps.map((label, idx) => {
          const state =
            idx < activeStepIdx
              ? 'is-done'
              : idx === activeStepIdx
                ? 'is-active'
                : 'is-pending';
          return (
            <li key={label} className={`ai-vto-stage-step ${state}`}>
              <span className="ai-vto-step-dot" aria-hidden="true">
                {idx < activeStepIdx ? (
                  <Check size={10} weight="bold" />
                ) : (
                  <span className="ai-vto-step-inner" />
                )}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>

      {/* Interactive Rotating Tip Card (click to flip!) */}
      <button
        type="button"
        className="ai-vto-stage-tip"
        onClick={() => setTipOffset((n) => n + 1)}
        title="Bấm để xem mẹo tiếp theo"
      >
        <span className="ai-vto-tip-badge">Mẹo hay</span>
        <span key={tipIndex} className="ai-vto-tip-text">
          {TRYON_WAITING_TIPS[tipIndex]}
        </span>
      </button>
    </div>
  );
}

function loadPersistedMessages(scopeKey: string): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(`${CHAT_STORAGE_PREFIX}${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(-30).map((m) => ({
      ...m,
      // Revoked blob URLs do not survive reloads
      imagePreviewUrl:
        m.imagePreviewUrl && !m.imagePreviewUrl.startsWith('blob:')
          ? m.imagePreviewUrl
          : undefined,
      isStreaming: false,
    }));
  } catch {
    return [];
  }
}

function loadOrCreateSessionId(scopeKey: string): string {
  try {
    const existing = window.localStorage.getItem(
      `${SESSION_STORAGE_PREFIX}${scopeKey}`,
    );
    if (existing) return existing;
    const created = `web-buyer-${scopeKey}-${Date.now().toString(36)}`;
    window.localStorage.setItem(`${SESSION_STORAGE_PREFIX}${scopeKey}`, created);
    return created;
  } catch {
    return `web-buyer-${scopeKey}`;
  }
}

export interface BuyerAiDrawerProps {
  open: boolean;
  onOpen?: () => void;
  onClose: () => void;
  activeShop: PublicShopDto | null;
  focusedProduct: PublicProductDto | null;
  initialPrompt?: string;
  autoSendPrompt?: { id: number; text: string } | null;
  catalogStats?: { productCount: number; shopCount: number };
  onQuickAddToCart?: (card: RecommendedProductCardDto) => Promise<boolean> | void;
}

function renderInlineRich(
  text: string,
  cards?: RecommendedProductCardDto[],
  onOpenCard?: (cardId: string) => void,
): ReactNode {
  // Support both [Product Name](card:1) clickable links and **bold** inline tokens
  const parts = text.split(/(\[[^\]]+\]\(card:\d+\)|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\(card:(\d+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const cardIdx = Number(linkMatch[2]) - 1;
      const target = cards?.[cardIdx];
      if (target && onOpenCard) {
        return (
          <button
            key={idx}
            type="button"
            className="ai-table-prod-link"
            onClick={() => onOpenCard(target.id)}
          >
            {label}
          </button>
        );
      }
      return <strong key={idx}>{label}</strong>;
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function splitMarkdownTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function renderFormattedLines(
  text: string,
  cards?: RecommendedProductCardDto[],
  onOpenCard?: (cardId: string) => void,
): ReactNode {
  const lines = text.split('\n');
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      nodes.push(<div key={`sp-${i}`} className="ai-msg-spacer" />);
      i += 1;
      continue;
    }

    // Detect Markdown comparison table block (header + separator + >=1 rows)
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitMarkdownTableRow(trimmed);
      const bodyRows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith('|')) {
        bodyRows.push(splitMarkdownTableRow(lines[j]));
        j += 1;
      }
      nodes.push(
        <div key={`tbl-${i}`} className="ai-compare-table-wrap">
          <table className="ai-compare-table">
            <thead>
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className={hIdx === 0 ? 'is-axis-col' : ''}>
                    {renderInlineRich(h, cards, onOpenCard)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className={cIdx === 0 ? 'is-axis-col' : ''}>
                      {renderInlineRich(cell, cards, onOpenCard)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      i = j;
      continue;
    }

    // Standalone bold heading (e.g. "**Đủ màu để phối cả tuần**" or "### ...")
    const headingMatch = trimmed.match(/^(?:#{1,4}\s+)?\*\*([^*]+)\*\*:?$/);
    if (headingMatch) {
      nodes.push(
        <h4 key={`hd-${i}`} className="ai-editorial-heading">
          {headingMatch[1].trim()}
        </h4>,
      );
      i += 1;
      continue;
    }

    if (/^[-•*]\s+/.test(trimmed)) {
      nodes.push(
        <div key={`bl-${i}`} className="ai-editorial-bullet">
          <span className="ai-editorial-dot" aria-hidden="true">
            •
          </span>
          <span>
            {renderInlineRich(
              trimmed.replace(/^[-•*]\s+/, ''),
              cards,
              onOpenCard,
            )}
          </span>
        </div>,
      );
      i += 1;
      continue;
    }

    nodes.push(
      <p key={`p-${i}`} className="ai-editorial-para">
        {renderInlineRich(trimmed, cards, onOpenCard)}
      </p>,
    );
    i += 1;
  }

  return nodes;
}

function renderInterleavedEditorial(
  text: string,
  cards: RecommendedProductCardDto[],
  renderCard: (card: RecommendedProductCardDto, key: string) => ReactNode,
  onOpenCard: (cardId: string) => void,
  isStreaming = false,
): ReactNode {
  const tokenRegex = /\[\[CARD\s*:\s*(\d+)\]\]/gi;
  const nodes: ReactNode[] = [];
  const renderedCardIndices = new Set<number>();

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let segIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    if (before.trim()) {
      nodes.push(
        <div key={`txt-${segIdx++}`} className="ai-bubble-text">
          {renderFormattedLines(before.trim(), cards, onOpenCard)}
        </div>,
      );
    }
    const cardIdx = Number(match[1]) - 1;
    if (
      cardIdx >= 0 &&
      cardIdx < cards.length &&
      !renderedCardIndices.has(cardIdx)
    ) {
      renderedCardIndices.add(cardIdx);
      nodes.push(
        <div key={`inline-card-${cardIdx}`} className="ai-inline-card-wrap">
          {renderCard(cards[cardIdx], `inline-${cards[cardIdx].id}`)}
        </div>,
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  const tail = text.slice(lastIndex);
  if (tail.trim()) {
    nodes.push(
      <div key={`txt-tail-${segIdx}`} className="ai-bubble-text">
        {renderFormattedLines(tail.trim(), cards, onOpenCard)}
        {isStreaming && <span className="ai-stream-cursor" aria-hidden="true" />}
      </div>,
    );
  } else if (isStreaming) {
    nodes.push(
      <div key="cursor-only" className="ai-bubble-text">
        <span className="ai-stream-cursor" aria-hidden="true" />
      </div>,
    );
  }

  // Render any remaining cards not referenced by an inline [[CARD:n]] marker once stream finishes
  if (!isStreaming) {
    const remaining = cards.filter((_, idx) => !renderedCardIndices.has(idx));
    if (remaining.length > 0) {
      nodes.push(
        <div key="remaining-cards" className="ai-rec-cards-list">
          {remaining.map((c) => renderCard(c, `rem-${c.id}`))}
        </div>,
      );
    }
  }

  return nodes;
}

function resolveCardFallbackImage(category: string): string {
  if (category === 'FASHION' || category === 'LIPSTICK' || category === 'SKINCARE') {
    return CATEGORY_FALLBACK_IMAGES[category as ProductCategory];
  }
  return CATEGORY_FALLBACK_IMAGES.FASHION;
}

export function BuyerAiDrawer({
  open,
  onOpen,
  onClose,
  activeShop,
  focusedProduct,
  initialPrompt,
  autoSendPrompt,
  onQuickAddToCart,
}: BuyerAiDrawerProps) {
  const navigate = useNavigate();
  const { isChristmas } = useSeasonalPack();
  const effectiveShopId = focusedProduct?.shopId ?? activeShop?.shopId ?? null;
  const effectiveShopName =
    focusedProduct?.shopName ?? activeShop?.shopName ?? null;
  const contextScope: HarnessContextScope = effectiveShopId
    ? 'SHOP_SCOPED'
    : 'PLATFORM_WIDE';
  const scopeKey = effectiveShopId ?? 'platform';

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string>(
    'Đang kiểm tra dữ liệu thật & phân tích...',
  );
  const [sessionId, setSessionId] = useState<string>(() =>
    loadOrCreateSessionId(scopeKey),
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadPersistedMessages(scopeKey),
  );
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState<string | null>(null);
  const [expandedTechIds, setExpandedTechIds] = useState<Record<string, boolean>>({});
  const [selectedVariantByCard, setSelectedVariantByCard] = useState<
    Record<string, string>
  >({});
  const [addingCardId, setAddingCardId] = useState<string | null>(null);
  const [addedCardIds, setAddedCardIds] = useState<Record<string, boolean>>({});

  // Virtual Try-On Mini Studio state (FASHION-focused, powered by Gemini Nano Banana 2.1)
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const [quickPromptsOpen, setQuickPromptsOpen] = useState(true);
  const [tryOnMode, setTryOnMode] = useState<'OUTFIT' | 'COMPARE_AB'>('OUTFIT');
  const [tryOnRack, setTryOnRack] = useState<TryOnRackItem[]>([]);
  const [tryOnGender, setTryOnGender] = useState<VirtualTryOnGender>('MALE');
  const [tryOnHeight, setTryOnHeight] = useState<number>(173);
  const [tryOnWeight, setTryOnWeight] = useState<number>(65);
  const [tryOnScene, setTryOnScene] = useState<VirtualTryOnScene>('STUDIO');
  const [tryOnPersonFile, setTryOnPersonFile] = useState<File | null>(null);
  const [tryOnPersonPreview, setTryOnPersonPreview] = useState<string | null>(null);
  const [tryOnCatalog, setTryOnCatalog] = useState<TryOnRackItem[]>([]);
  const [tryOnCatalogLoading, setTryOnCatalogLoading] = useState(false);
  const [tryOnCatalogPlatformFallback, setTryOnCatalogPlatformFallback] = useState(false);
  const [lightboxTryOn, setLightboxTryOn] = useState<{
    imageUrl: string;
    title: string;
    subtitle: string;
    disclaimer: string;
  } | null>(null);
  const [activeTryOnJob, setActiveTryOnJob] = useState<ActiveTryOnJob | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tryOnFileInputRef = useRef<HTMLInputElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  // Sync persisted messages & sessionId when buyer switches between platform & a specific shop
  useEffect(() => {
    setMessages(loadPersistedMessages(scopeKey));
    setSessionId(loadOrCreateSessionId(scopeKey));
  }, [scopeKey]);

  useEffect(() => {
    const hasStreaming = messages.some((m) => m.isStreaming);
    if (hasStreaming) return;
    try {
      const toPersist = messages.slice(-30).map((m) => ({
        ...m,
        imagePreviewUrl:
          m.imagePreviewUrl && !m.imagePreviewUrl.startsWith('blob:')
            ? m.imagePreviewUrl
            : undefined,
        // Strip large base64 try-on image payloads before writing to localStorage (5MB cap)
        meta: m.meta
          ? {
              ...m.meta,
              virtualTryOn: m.meta.virtualTryOn
                ? { ...m.meta.virtualTryOn, imageDataUrl: '' }
                : m.meta.virtualTryOn,
            }
          : undefined,
        isStreaming: false,
      }));
      window.localStorage.setItem(
        `${CHAT_STORAGE_PREFIX}${scopeKey}`,
        JSON.stringify(toPersist),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, scopeKey]);

  // Lazily load FASHION products for Quick-Pick inside Phòng Thử Đồ Mini
  useEffect(() => {
    if (!tryOnOpen) return;
    let cancelled = false;
    setTryOnCatalogLoading(true);
    void (async () => {
      let fallbackUsed = false;
      let res = await fetchPublicCatalog({
        category: 'FASHION',
        shopId: effectiveShopId ?? undefined,
      });
      if (effectiveShopId && res.products.length === 0) {
        fallbackUsed = true;
        res = await fetchPublicCatalog({ category: 'FASHION' });
      }
      if (cancelled) return;
      const mapped: TryOnRackItem[] = res.products.slice(0, 12).map((p) => ({
        id: p.id,
        name: p.name,
        imageUrl: getProductImageUrl(p),
        minPrice: p.variants.length
          ? Math.min(...p.variants.map((v) => v.sellingPrice))
          : 0,
        shopName: p.shopName,
        category: p.category,
      }));
      setTryOnCatalog(mapped);
      setTryOnCatalogPlatformFallback(fallbackUsed);
      setTryOnCatalogLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tryOnOpen, effectiveShopId]);

  // Auto-seed rack with focused FASHION product when opening Mini Studio empty
  useEffect(() => {
    if (
      tryOnOpen &&
      tryOnRack.length === 0 &&
      focusedProduct &&
      focusedProduct.category === 'FASHION'
    ) {
      setTryOnRack([
        {
          id: focusedProduct.id,
          name: focusedProduct.name,
          imageUrl: getProductImageUrl(focusedProduct),
          minPrice: focusedProduct.variants.length
            ? Math.min(...focusedProduct.variants.map((v) => v.sellingPrice))
            : 0,
          shopName: focusedProduct.shopName,
          category: focusedProduct.category,
        },
      ]);
    }
  }, [tryOnOpen, tryOnRack.length, focusedProduct]);

  const handleClearConversation = () => {
    setMessages([]);
    setAddedCardIds({});
    setSelectedVariantByCard({});
    const freshSession = `web-buyer-${scopeKey}-${Date.now().toString(36)}`;
    setSessionId(freshSession);
    try {
      window.localStorage.removeItem(`${CHAT_STORAGE_PREFIX}${scopeKey}`);
      window.localStorage.setItem(
        `${SESSION_STORAGE_PREFIX}${scopeKey}`,
        freshSession,
      );
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    drawerRef.current?.focus({ preventScroll: true });
    return () => {
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        const trigger = previous?.isConnected && previous !== document.body
          ? previous
          : document.getElementById('buyer-ai-launcher');
        trigger?.focus({ preventScroll: true });
      });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (lightboxTryOn) {
          setLightboxTryOn(null);
        } else {
          onClose();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = lightboxTryOn ? lightboxRef.current : drawerRef.current;
      const controls = Array.from(panel?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]',
      ) ?? []).filter((control) => control.tabIndex >= 0 && control.getClientRects().length > 0);
      if (!panel || controls.length === 0) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active) || active === panel || (e.shiftKey ? active === first : active === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, lightboxTryOn]);

  const clearTryOnPersonPhoto = () => {
    if (tryOnPersonPreview) {
      URL.revokeObjectURL(tryOnPersonPreview);
    }
    setTryOnPersonFile(null);
    setTryOnPersonPreview(null);
    if (tryOnFileInputRef.current) {
      tryOnFileInputRef.current.value = '';
    }
  };

  const handleTryOnPersonFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'error',
          text: 'Ảnh cá nhân vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.',
        },
      ]);
      return;
    }
    if (tryOnPersonPreview) {
      URL.revokeObjectURL(tryOnPersonPreview);
    }
    setTryOnPersonFile(file);
    setTryOnPersonPreview(URL.createObjectURL(file));
  };

  const toggleRackItem = (item: TryOnRackItem) => {
    setTryOnRack((prev) => {
      const exists = prev.some((x) => x.id === item.id);
      if (exists) {
        return prev.filter((x) => x.id !== item.id);
      }
      const maxSlots = tryOnMode === 'COMPARE_AB' ? 2 : 3;
      if (prev.length >= maxSlots) {
        return [...prev.slice(1), item];
      }
      return [...prev, item];
    });
  };

  const runVirtualTryOn = async (override?: {
    items?: TryOnRackItem[];
    mode?: VirtualTryOnMode;
    scene?: VirtualTryOnScene;
    gender?: VirtualTryOnGender;
    heightCm?: number;
    weightKg?: number;
    personFile?: File | null;
  }) => {
    if (sending) return;
    const items = override?.items ?? tryOnRack;
    const desiredMode =
      override?.mode ??
      (tryOnMode === 'COMPARE_AB'
        ? 'COMPARE_AB'
        : (override?.personFile ?? tryOnPersonFile)
          ? 'PERSONAL'
          : 'OUTFIT');
    const scene = override?.scene ?? tryOnScene;
    const gender = override?.gender ?? tryOnGender;
    const heightCm = override?.heightCm ?? tryOnHeight;
    const weightKg = override?.weightKg ?? tryOnWeight;
    const personFile =
      override && 'personFile' in override ? override.personFile : tryOnPersonFile;

    if (items.length === 0) {
      setTryOnOpen(true);
      return;
    }
    if (desiredMode === 'COMPARE_AB' && items.length < 2) {
      setTryOnOpen(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'error',
          text: 'Chế độ So sánh mặc thử A vs B cần chọn đủ 2 sản phẩm Thời trang trong Phòng thử đồ.',
        },
      ]);
      return;
    }

    setTryOnOpen(false);
    const shortNames = items.map((x) => x.name.slice(0, 38)).join(
      desiredMode === 'COMPARE_AB' ? ' vs ' : ' + ',
    );
    const subjectDesc = personFile
      ? 'lên ảnh của bạn (xử lý RAM)'
      : `dáng ${gender === 'MALE' ? 'Nam' : gender === 'FEMALE' ? 'Nữ' : 'Unisex'} ${heightCm}cm · ${weightKg}kg`;

    setMessages((prev) => [
      ...prev,
      {
        id: `u-vto-${Date.now()}`,
        sender: 'user',
        text:
          desiredMode === 'COMPARE_AB'
            ? `So sánh mặc thử A vs B: ${shortNames} (${subjectDesc} · ${sceneLabelVi(scene)})`
            : `Mặc thử AI: ${shortNames} (${subjectDesc} · ${sceneLabelVi(scene)})`,
      },
    ]);

    setSending(true);
    setActiveTryOnJob({
      mode: desiredMode,
      scene,
      gender,
      heightCm,
      weightKg,
      items,
      personPreviewUrl: personFile ? tryOnPersonPreview : null,
      startedAt: Date.now(),
    });
    setProgressLabel(
      desiredMode === 'COMPARE_AB'
        ? 'Đang dựng ảnh so sánh mặc thử A vs B bằng Gemini Nano Banana 2.1 (~18–22s)...'
        : personFile
          ? 'Đang ghép trang phục lên ảnh của bạn trên RAM bằng Gemini Nano Banana 2.1 (~18–22s)...'
          : 'Đang dựng ảnh mặc thử lookbook bằng Gemini Nano Banana 2.1 (~18–22s)...',
    );

    const res = await requestBuyerVirtualTryOn({
      productIds: items.map((x) => x.id),
      mode: desiredMode,
      gender,
      heightCm,
      weightKg,
      scene,
      personImageFile: personFile ?? null,
    });

    setActiveTryOnJob(null);
    setSending(false);

    if (res.ok) {
      const vto = res.data;
      const cards = vto.products ?? [];
      const cardTokens = cards.map((_, i) => `[[CARD:${i + 1}]]`).join('\n');
      const syntheticMeta: HarnessChatReply = {
        traceId: `vto-${Date.now().toString(36)}`,
        reply: vto.stylistNote,
        blockedByGuardrail: false,
        guardrailReason: null,
        activeLayers: [
          'SYSTEM_PROMPT',
          'RAG',
          'RBAC_FILTER',
          'GUARDRAILS',
          'VIRTUAL_TRY_ON',
        ],
        citations: [
          ...cards.map((c) => `product:${c.id}`),
          `model:${vto.modelUsed}`,
        ],
        cacheHit: vto.cacheHit,
        latencyMs: vto.latencyMs,
        llmUsed: vto.modelUsed,
        recommendedProducts: cards,
        followUpPrompts: [
          'Tư vấn chọn size chi tiết hơn cho các mẫu này',
          ...(cards.length >= 2 && vto.mode !== 'COMPARE_AB'
            ? ['So sánh mặc thử song song A vs B cho 2 mẫu này']
            : []),
        ],
        virtualTryOn: vto,
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `a-vto-${Date.now()}`,
          sender: 'assistant',
          text: `${vto.stylistNote}${cardTokens ? `\n\n${cardTokens}` : ''}`,
          meta: syntheticMeta,
        },
      ]);
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-vto-${Date.now()}`,
          sender: 'error',
          text: res.error,
        },
      ]);
    }
  };

  // Global cross-page trigger (from ProductDetailPage / ProductComparePage)
  const runTryOnRef = useRef(runVirtualTryOn);
  runTryOnRef.current = runVirtualTryOn;

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<OpenTryOnEventDetail>;
      const detail = custom.detail;
      if (!detail || !Array.isArray(detail.products)) {
        return;
      }
      const nextMode: 'OUTFIT' | 'COMPARE_AB' =
        detail.mode === 'COMPARE_AB' && detail.products.length >= 2
          ? 'COMPARE_AB'
          : 'OUTFIT';
      const sliced = detail.products.slice(0, nextMode === 'COMPARE_AB' ? 2 : 3);
      setTryOnMode(nextMode);
      if (sliced.length > 0) {
        setTryOnRack(sliced);
      }
      onOpen?.();
      if (detail.autoRun && sliced.length > 0) {
        setTryOnOpen(false);
        setTimeout(() => {
          void runTryOnRef.current({ items: sliced, mode: nextMode });
        }, 80);
      } else {
        setTryOnOpen(true);
      }
    };
    window.addEventListener(OPEN_TRYON_EVENT, handler as EventListener);
    return () =>
      window.removeEventListener(OPEN_TRYON_EVENT, handler as EventListener);
  }, [onOpen]);

  useEffect(() => {
    if (open && initialPrompt) {
      setInput(initialPrompt);
    }
  }, [open, initialPrompt]);

  const lastAutoSentIdRef = useRef<number | null>(null);
  const submitQuestionRef = useRef<(question: string) => Promise<void>>(async () => {});

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const clearPendingImage = () => {
    if (pendingImagePreview) {
      URL.revokeObjectURL(pendingImagePreview);
    }
    setPendingImageFile(null);
    setPendingImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'error',
          text: 'Ảnh vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.',
        },
      ]);
      return;
    }
    if (pendingImagePreview) {
      URL.revokeObjectURL(pendingImagePreview);
    }
    setPendingImageFile(file);
    setPendingImagePreview(URL.createObjectURL(file));
    inputRef.current?.focus();
  };

  const suggestedPromptItems: Array<{ label: string; prompt: string }> = focusedProduct
    ? [
        ...(focusedProduct.category === 'FASHION'
          ? [
              {
                label: 'Mặc thử AI món này',
                prompt: `Mặc thử "${focusedProduct.name.slice(0, 32)}" lên dáng mẫu 1m73 65kg studio`,
              },
            ]
          : []),
        {
          label: 'Khách khen chê gì? Có ảo không?',
          prompt: `Khách mua "${focusedProduct.name.slice(0, 36)}" khen chê gì, có đánh giá ảo không?`,
        },
        {
          label: focusedProduct.category === 'FASHION' ? 'Tư vấn chọn size & phối đồ' : 'Tư vấn chọn phân loại hợp nhu cầu',
          prompt:
            focusedProduct.category === 'FASHION'
              ? `Tư vấn chọn size chuẩn và gợi ý phối thêm đồ hợp với "${focusedProduct.name.slice(0, 34)}"`
              : `Tư vấn chi tiết cách dùng và chọn phân loại phù hợp nhất cho "${focusedProduct.name.slice(0, 34)}"`,
        },
        {
          label: 'So sánh với mẫu tương tự',
          prompt: `So sánh "${focusedProduct.name.slice(0, 34)}" với mẫu tương tự cùng ngành`,
        },
      ]
    : effectiveShopName
      ? [
          ...(effectiveShopName.toLowerCase().includes('teelab') ||
          effectiveShopName.toLowerCase().includes('thời trang')
            ? [
                {
                  label: 'Mặc thử bộ nổi bật của shop',
                  prompt: `Mặc thử bộ đồ nổi bật nhất của ${effectiveShopName} (dáng 1m73 65kg)`,
                },
              ]
            : []),
          {
            label: 'Mẫu bán chạy & tin cậy nhất',
            prompt: `Gợi ý sản phẩm bán chạy và đáng tin cậy nhất của ${effectiveShopName}`,
          },
          {
            label: 'So sánh 2 mẫu nổi bật',
            prompt: `So sánh 2 mẫu hàng đầu của ${effectiveShopName} giúp mình`,
          },
          {
            label: 'Sản phẩm đẹp dưới 300k',
            prompt: `Tìm sản phẩm được khen nhiều dưới 300.000đ của ${effectiveShopName}`,
          },
        ]
      : [
          {
            label: 'Phối đồ đám cưới nữ 1m58',
            prompt: 'Cuối tuần mình đi đám cưới buổi tối ở Đà Nẵng, mình là nữ cao 1m58 nặng 48kg, phối cho mình set đồ lịch sự sang chảnh nhé',
          },
          {
            label: 'Công sở nam 1m72 mùa đông',
            prompt: 'Nam 1m72 nặng 68kg muốn mua áo mặc đi làm công sở mùa đông cho gọn gàng, lịch sự, không quá già',
          },
          {
            label: 'Đi Sapa giữ ấm < 1 triệu',
            prompt: 'Tháng 1 mình đi Sapa 3 ngày 2 đêm, trời rất lạnh, ngân sách dưới 1 triệu phối giúp mình bộ giữ ấm đẹp để chụp ảnh',
          },
          {
            label: 'Son tôn da ngăm, không khô',
            prompt: 'Da mình hơi ngăm, môi hơi khô, tư vấn cho mình màu son lì hoặc son bóng nào tôn da mà không làm khô môi',
          },
          {
            label: 'Đồ đánh pickleball thấm mồ hôi',
            prompt: 'Tìm giúp mình áo quần mặc đi đánh pickleball chiều tối thấm mồ hôi tốt, mặc thoải mái',
          },
          {
            label: 'Da dầu mụn ~500k (SRM + Kem)',
            prompt: 'Da mình dầu mụn ẩn dễ kích ứng, tài chính khoảng 500k thì nên mua sữa rửa mặt với kem dưỡng nào để dịu da?',
          },
          {
            label: 'Balo laptop 15.6" + áo thun',
            prompt: 'Mình là sinh viên muốn mua balo đựng laptop 15.6 inch chống nước kèm 1-2 áo thun trơn mặc đi học hằng ngày',
          },
          {
            label: 'Quà Noel bạn gái ≤ 300k',
            prompt: 'Sắp tới Noel mình muốn mua quà cho bạn gái tầm 300k đổ lại, bạn ấy hay trang điểm nhẹ nhàng kiểu Hàn Quốc',
          },
          {
            label: "So sánh tẩy trang Cocoon & L'Oreal",
            prompt: "So sánh giúp mình nước tẩy trang của Cocoon và L'Oreal xem cái nào hợp da nhạy cảm và ít bị chê hơn",
          },
        ];

  const welcomePrompts = suggestedPromptItems.slice(0, 5);

  const submitQuestion = async (question: string) => {
    const trimmed = question.trim();
    if ((!trimmed && !pendingImageFile) || sending) return;

    const imageFileToSend = pendingImageFile;
    const previewToShow = pendingImagePreview;

    // Detach from composer without revoking object URL (kept in message history)
    setPendingImageFile(null);
    setPendingImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    const userMsgId = `u-${Date.now()}`;
    const displayText =
      trimmed || 'Tìm giúp mình sản phẩm giống ảnh này';

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        sender: 'user',
        text: displayText,
        imagePreviewUrl: previewToShow ?? undefined,
      },
    ]);
    setInput('');
    setSending(true);
    const looksLikeTryOn =
      /(mặc thử|thử đồ|thử bộ|phối thử|lên dáng|lên người|gen ảnh mặc|tạo ảnh mặc|dựng ảnh mặc|try[\s-]?on)/i.test(
        displayText,
      );
    const fallbackPreviewItems: TryOnRackItem[] =
      tryOnRack.length > 0
        ? tryOnRack
        : focusedProduct && focusedProduct.category === 'FASHION'
          ? [
              {
                id: focusedProduct.id,
                name: focusedProduct.name,
                imageUrl: getProductImageUrl(focusedProduct),
                category: focusedProduct.category,
              },
            ]
          : [];
    if (looksLikeTryOn) {
      setActiveTryOnJob(
        inferTryOnJobFromChatText(
          displayText,
          imageFileToSend ? previewToShow : null,
          fallbackPreviewItems,
        ),
      );
    }
    setProgressLabel(
      imageFileToSend
        ? looksLikeTryOn
          ? 'Đang ghép trang phục lên ảnh của bạn...'
          : 'Đang phân tích hình ảnh & tìm mẫu tương tự...'
        : looksLikeTryOn
          ? 'Đang dựng ảnh mặc thử lookbook...'
          : 'Đang phân tích nhu cầu & tìm sản phẩm phù hợp...',
    );

    if (imageFileToSend) {
      const result = await sendBuyerVisualHarnessChat({
        imageFile: imageFileToSend,
        message: displayText,
        contextScope,
        shopId: effectiveShopId,
        productId: focusedProduct?.id ?? null,
        sessionId,
      });
      setActiveTryOnJob(null);
      setSending(false);
      if (result.ok) {
        if (result.data.visualDetection && previewToShow) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userMsgId
                ? { ...m, visualDetection: result.data.visualDetection }
                : m,
            ),
          );
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: result.data.reply,
            meta: result.data,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            sender: 'error',
            text: result.error,
          },
        ]);
      }
      return;
    }

    // Text flow: live SSE streaming with real-time step progress + smooth typing
    const assistantMsgId = `a-${Date.now()}`;
    let streamBubbleAdded = false;

    const result = await streamBuyerHarnessChat(
      {
        message: displayText,
        contextScope,
        shopId: effectiveShopId,
        productId: focusedProduct?.id ?? null,
        sessionId,
      },
      {
        onStatus: (step, label) => {
          if (label) setProgressLabel(label);
          if (step && step.startsWith('tryon_')) {
            setActiveTryOnJob((prev) =>
              prev ??
              inferTryOnJobFromChatText(displayText, null, fallbackPreviewItems),
            );
          }
        },
        onMeta: (metaPartial) => {
          setActiveTryOnJob(null);
          streamBubbleAdded = true;
          setMessages((prev) => [
            ...prev,
            {
              id: assistantMsgId,
              sender: 'assistant',
              text: '',
              meta: { ...metaPartial, reply: '' },
              isStreaming: true,
            },
          ]);
        },
        onDelta: (chunk) => {
          if (!streamBubbleAdded) {
            streamBubbleAdded = true;
            setMessages((prev) => [
              ...prev,
              {
                id: assistantMsgId,
                sender: 'assistant',
                text: chunk,
                isStreaming: true,
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, text: m.text + chunk }
                  : m,
              ),
            );
          }
        },
        onDone: () => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, isStreaming: false } : m,
            ),
          );
        },
      },
    );

    setActiveTryOnJob(null);
    setSending(false);

    if (result.ok) {
      if (!streamBubbleAdded) {
        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            sender: 'assistant',
            text: result.data.reply,
            meta: result.data,
            isStreaming: false,
          },
        ]);
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  text: result.data.reply || m.text,
                  meta: result.data,
                  isStreaming: false,
                }
              : m,
          ),
        );
      }
    } else {
      if (streamBubbleAdded) {
        setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: 'error',
          text: result.error,
        },
      ]);
    }
  };

  submitQuestionRef.current = submitQuestion;

  useEffect(() => {
    if (!open || !autoSendPrompt || !autoSendPrompt.text.trim()) return;
    if (lastAutoSentIdRef.current === autoSendPrompt.id) return;
    lastAutoSentIdRef.current = autoSendPrompt.id;
    setTryOnOpen(false);
    const timer = window.setTimeout(() => {
      void submitQuestionRef.current(autoSendPrompt.text);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, autoSendPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(input);
  };

  const resolveActiveCardVariant = (
    card: RecommendedProductCardDto,
    cardKey: string,
  ): CardVariantOptionDto | null => {
    const list = card.variants ?? [];
    if (!list.length) return null;
    const chosenId = selectedVariantByCard[cardKey] ?? card.defaultVariantId;
    return list.find((v) => v.id === chosenId) ?? list[0] ?? null;
  };

  const handleQuickAdd = async (
    card: RecommendedProductCardDto,
    activeVariant: CardVariantOptionDto | null,
    cardKey: string,
  ) => {
    const effectiveCard: RecommendedProductCardDto = activeVariant
      ? {
          ...card,
          defaultVariantId: activeVariant.id,
          defaultSkuCode: activeVariant.skuCode,
          minPrice: activeVariant.sellingPrice,
        }
      : card;

    if (!onQuickAddToCart) {
      onClose();
      navigate(`/products/${card.id}`);
      return;
    }
    setAddingCardId(cardKey);
    try {
      const ok = await onQuickAddToCart(effectiveCard);
      if (ok !== false) {
        setAddedCardIds((prev) => ({ ...prev, [cardKey]: true }));
      }
    } finally {
      setAddingCardId(null);
    }
  };

  if (!open) {
    if (!onOpen) return null;
    return (
      <button
        type="button"
        id="buyer-ai-launcher"
        className="ai-floating-fab"
        onClick={onOpen}
        aria-label="Mở Trợ lý Mua sắm MIXI"
      >
        <span className="ai-fab-mark is-mascot-mark" aria-hidden="true">
          <img
            src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
            alt=""
            width={24}
            height={24}
          />
        </span>
        <span className="ai-fab-label"><strong>{focusedProduct ? 'Hỏi về sản phẩm' : 'Trợ lý mua sắm'}</strong></span>
      </button>
    );
  }

  return (
    <div
      className="drawer-backdrop buyer-ai-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="ai-drawer ai-drawer-v2"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-drawer-title"
      >
        <div className="ai-drawer-header">
          <div className="ai-drawer-brand">
            <div className="ai-drawer-icon is-mascot-mark" aria-hidden="true">
              <img
                src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
                alt=""
                width={34}
                height={34}
              />
              <span className="ai-online-pulse" aria-hidden="true" />
            </div>
            <div className="ai-drawer-brand-copy">
              <div className="ai-drawer-title-row">
                <h2 id="ai-drawer-title">MIXI AI Stylist</h2>
                <span className="ai-drawer-live-tag">
                  <Sparkle size={10} weight="fill" aria-hidden="true" />
                  Trực tuyến
                </span>
              </div>
              <p className="ai-drawer-subtitle">
                Tư vấn từ thông số thật, đánh giá đã kiểm định &amp; thử đồ AI
              </p>
            </div>
          </div>

          <div className="ai-header-controls">
            {messages.length > 0 && (
              <button
                type="button"
                className="icon-close-btn"
                onClick={handleClearConversation}
                title="Bắt đầu cuộc trò chuyện mới"
                aria-label="Xóa lịch sử trò chuyện"
              >
                <Trash size={16} weight="regular" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="icon-close-btn"
              onClick={onClose}
              aria-label="Đóng Trợ lý AI"
            >
              <X size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>

        {(focusedProduct || effectiveShopName) && (
          <div className="ai-scope-banner">
            <Storefront size={15} aria-hidden="true" />
            <span className="ai-scope-banner-text">
              {focusedProduct ? 'Sản phẩm ' : 'Gian hàng '}
              <strong>{focusedProduct?.name ?? effectiveShopName}</strong>
            </span>
          </div>
        )}

        {/* Collapsible Phòng Thử Đồ Mini (FASHION · Gemini Nano Banana 2.1) */}
        {tryOnOpen && (
          <div className="ai-tryon-studio" id="buyer-ai-tryon" aria-label="Phòng thử đồ AI">
            <div className="ai-tryon-studio-head">
              <div className="ai-tryon-mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tryOnMode === 'OUTFIT'}
                  className={`ai-tryon-mode-tab ${tryOnMode === 'OUTFIT' ? 'is-active' : ''}`}
                  onClick={() => setTryOnMode('OUTFIT')}
                >
                  <TShirt size={14} weight="duotone" aria-hidden="true" />
                  <span>Phối bộ (1–3 món)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tryOnMode === 'COMPARE_AB'}
                  className={`ai-tryon-mode-tab ${tryOnMode === 'COMPARE_AB' ? 'is-active' : ''}`}
                  onClick={() => {
                    setTryOnMode('COMPARE_AB');
                    setTryOnRack((prev) => prev.slice(0, 2));
                  }}
                >
                  <Scales size={14} weight="duotone" aria-hidden="true" />
                  <span>So sánh A vs B</span>
                </button>
              </div>
              <button
                type="button"
                className="ai-tryon-engine-tag"
                style={{ cursor: 'pointer', border: 0 }}
                onClick={() => {
                  const ids = tryOnRack.map((r) => r.id).join(',');
                  const q = new URLSearchParams();
                  if (tryOnMode === 'COMPARE_AB') q.set('mode', 'COMPARE_AB');
                  if (ids) q.set('ids', ids);
                  onClose();
                  navigate(`/try-on${q.toString() ? `?${q.toString()}` : ''}`);
                }}
              >
                Mở toàn màn hình ↗
              </button>
            </div>

            {/* Selected Rack */}
            <div className="ai-tryon-section">
              <div className="ai-tryon-label-row">
                <span className="ai-tryon-label">
                  {tryOnMode === 'COMPARE_AB'
                    ? `Chọn 2 mẫu để mặc thử đối chiếu (${tryOnRack.length}/2)`
                    : `Sản phẩm đang chọn (${tryOnRack.length}/3)`}
                </span>
                {tryOnRack.length > 0 && (
                  <button
                    type="button"
                    className="ai-tryon-clear-link"
                    onClick={() => setTryOnRack([])}
                  >
                    Xóa chọn
                  </button>
                )}
              </div>

              {tryOnRack.length > 0 ? (
                <div className="ai-tryon-rack">
                  {tryOnRack.map((item, idx) => (
                    <div key={item.id} className="ai-tryon-rack-chip">
                      {tryOnMode === 'COMPARE_AB' && (
                        <span className="ai-tryon-ab-badge">
                          {idx === 0 ? 'A' : 'B'}
                        </span>
                      )}
                      <img
                        src={item.imageUrl || CATEGORY_FALLBACK_IMAGES.FASHION}
                        alt={item.name}
                      />
                      <span className="ai-tryon-rack-name">{item.name}</span>
                      <button
                        type="button"
                        className="ai-tryon-rack-rm"
                        onClick={() => toggleRackItem(item)}
                        aria-label={`Bỏ ${item.name}`}
                      >
                        <X size={12} weight="bold" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="ai-tryon-empty-hint">
                  Chạm nhanh 1–3 món Thời trang bên dưới (hoặc bấm &ldquo;+ Phối bộ&rdquo; trên thẻ sản phẩm trong chat).
                </p>
              )}

              {/* Quick-pick FASHION catalog shelf */}
              <div className="ai-tryon-picker-wrap">
                {tryOnCatalogPlatformFallback && (
                  <div className="ai-tryon-fallback-note">
                    Gian hàng hiện tại không thuộc Thời trang — đang gợi ý mẫu Thời trang nổi bật trên sàn:
                  </div>
                )}
                {tryOnCatalogLoading ? (
                  <div className="ai-tryon-picker-loading">Đang tải mẫu Thời trang...</div>
                ) : (
                  <div className="ai-tryon-picker-strip">
                    {tryOnCatalog.map((item) => {
                      const pickedIdx = tryOnRack.findIndex((r) => r.id === item.id);
                      const isPicked = pickedIdx !== -1;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`ai-tryon-pick-card ${isPicked ? 'is-picked' : ''}`}
                          onClick={() => toggleRackItem(item)}
                          title={item.name}
                        >
                          <div className="ai-tryon-pick-thumb">
                            <img
                              src={item.imageUrl || CATEGORY_FALLBACK_IMAGES.FASHION}
                              alt={item.name}
                            />
                            {isPicked && (
                              <span className="ai-tryon-pick-check">
                                {tryOnMode === 'COMPARE_AB' ? (
                                  pickedIdx === 0 ? 'A' : 'B'
                                ) : (
                                  <Check size={11} weight="bold" />
                                )}
                              </span>
                            )}
                          </div>
                          <span className="ai-tryon-pick-title">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Body measurements OR personal photo upload */}
            <div className="ai-tryon-controls-grid">
              <div className="ai-tryon-subject-box">
                <div className="ai-tryon-label-row">
                  <span className="ai-tryon-label">Vóc dáng người mẫu</span>
                </div>
                <div className="ai-tryon-gender-row">
                  {TRYON_GENDERS.map((g) => (
                    <button
                      key={g.code}
                      type="button"
                      className={`ai-tryon-pill ${tryOnGender === g.code ? 'is-active' : ''}`}
                      onClick={() => {
                        setTryOnGender(g.code);
                        setTryOnHeight(g.defaultHeight);
                        setTryOnWeight(g.defaultWeight);
                      }}
                    >
                      {g.label}
                    </button>
                  ))}
                  <label className="ai-tryon-num-field">
                    <input
                      type="number"
                      min={140}
                      max={200}
                      value={tryOnHeight}
                      onChange={(e) => setTryOnHeight(Number(e.target.value) || 170)}
                      aria-label="Chiều cao cm"
                    />
                    <span>cm</span>
                  </label>
                  <label className="ai-tryon-num-field">
                    <input
                      type="number"
                      min={35}
                      max={120}
                      value={tryOnWeight}
                      onChange={(e) => setTryOnWeight(Number(e.target.value) || 60)}
                      aria-label="Cân nặng kg"
                    />
                    <span>kg</span>
                  </label>
                </div>
              </div>

              <div className="ai-tryon-person-box">
                <input
                  ref={tryOnFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={handleTryOnPersonFile}
                />
                {tryOnPersonPreview ? (
                  <div className="ai-tryon-person-attached">
                    <img src={tryOnPersonPreview} alt="Ảnh cá nhân thử đồ" />
                    <div className="ai-tryon-person-meta">
                      <strong>Đang dùng ảnh của bạn</strong>
                      <span>
                        <LockSimple size={11} weight="fill" aria-hidden="true" /> Chỉ xử lý RAM · không lưu DB
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ai-tryon-rack-rm"
                      onClick={clearTryOnPersonPhoto}
                      aria-label="Bỏ ảnh cá nhân"
                    >
                      <X size={13} weight="bold" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ai-tryon-upload-btn"
                    onClick={() => tryOnFileInputRef.current?.click()}
                  >
                    <UserFocus size={16} weight="duotone" aria-hidden="true" />
                    <span>Hoặc tải ảnh toàn thân của bạn</span>
                    <small>
                      <LockSimple size={11} weight="fill" aria-hidden="true" /> RAM-only
                    </small>
                  </button>
                )}
              </div>
            </div>

            {/* Scene selector + Primary CTA */}
            <div className="ai-tryon-footer-row">
              <div className="ai-tryon-scene-row" aria-label="Chọn bối cảnh">
                {TRYON_SCENES.map((sc) => (
                  <button
                    key={sc.code}
                    type="button"
                    className={`ai-tryon-pill ${tryOnScene === sc.code ? 'is-active' : ''}`}
                    onClick={() => setTryOnScene(sc.code)}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ai-tryon-submit-btn"
                disabled={
                  sending ||
                  tryOnRack.length === 0 ||
                  (tryOnMode === 'COMPARE_AB' && tryOnRack.length < 2)
                }
                onClick={() => void runVirtualTryOn()}
              >
                <Sparkle size={15} weight="fill" aria-hidden="true" />
                <span>
                  {tryOnMode === 'COMPARE_AB'
                    ? 'So sánh mặc thử A vs B'
                    : tryOnPersonFile
                      ? 'Ghép đồ lên ảnh của bạn'
                      : 'Tạo ảnh mặc thử AI'}
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="ai-drawer-body">
          {messages.length === 0 ? (
            <div className="ai-welcome">
              <div className="ai-welcome-hero">
                <div className="ai-welcome-avatar" aria-hidden="true">
                  <img
                    src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
                    alt=""
                    width={46}
                    height={46}
                  />
                </div>
                <span className="ai-welcome-kicker">
                  <Sparkle size={12} weight="fill" aria-hidden="true" />
                  MIXI AI Copilot
                </span>
                <h3>{focusedProduct ? 'Bạn muốn biết gì về món này?' : 'Mình giúp bạn chọn đồ gì hôm nay?'}</h3>
                <p>
                  {focusedProduct
                    ? 'Hỏi nhanh chất liệu, bảng size, đánh giá thật từ người mua hoặc mặc thử AI.'
                    : 'Gợi ý phối đồ theo ngân sách, so sánh sản phẩm, tìm bằng ảnh & lọc review thật.'}
                </p>
              </div>
              <div className="ai-prompt-list" role="group" aria-label="Câu hỏi gợi ý">
                {welcomePrompts.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="ai-prompt-chip"
                    onClick={() => void submitQuestion(item.prompt)}
                  >
                    <Sparkle size={14} weight="duotone" className="ai-prompt-chip-ico" aria-hidden="true" />
                    <span>{item.prompt}</span>
                    <ArrowUpLeft size={14} className="ai-prompt-chip-arrow" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="ai-messages-list">
              {messages.map((msg) => {
                const techOpen = Boolean(expandedTechIds[msg.id]);
                const cards = msg.meta?.recommendedProducts ?? [];
                const followUps = msg.meta?.followUpPrompts ?? [];
                const det = msg.visualDetection;
                return (
                  <div
                    key={msg.id}
                    className={`ai-bubble-row is-${msg.sender}`}
                  >
                    {msg.sender === 'assistant' && (
                      <div className="ai-msg-sender-tag" aria-hidden="true">
                        <span className="ai-msg-mini-avatar">
                          <img
                            src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
                            alt=""
                            width={18}
                            height={18}
                          />
                        </span>
                        <span>MIXI AI</span>
                      </div>
                    )}
                    <div className={`ai-bubble is-${msg.sender}`}>
                      {msg.imagePreviewUrl && (
                        <div className="ai-sent-photo-wrap">
                          <img
                            src={msg.imagePreviewUrl}
                            alt="Ảnh khách gửi tìm kiếm"
                            className="ai-sent-photo"
                          />
                          {det && det.cropMode === 'YOLO_BBOX' && (
                            <div
                              className="ai-yolo-bbox"
                              style={{
                                left: `${det.bbox[0] * 100}%`,
                                top: `${det.bbox[1] * 100}%`,
                                width: `${(det.bbox[2] - det.bbox[0]) * 100}%`,
                                height: `${(det.bbox[3] - det.bbox[1]) * 100}%`,
                              }}
                              title="Vùng vật thể chính AI đã nhận diện"
                            />
                          )}
                          {det && (
                            <span className="ai-photo-tag">
                              {det.cropMode === 'YOLO_BBOX'
                                ? 'Đã khoanh vật thể chính'
                                : 'Phân tích toàn ảnh'}
                            </span>
                          )}
                        </div>
                      )}

                      {msg.sender === 'error' && (
                        <WarningCircle
                          size={16}
                          weight="fill"
                          className="ai-err-icon"
                          aria-hidden="true"
                        />
                      )}

                      {/* Virtual Try-On Generated Image Card */}
                      {msg.sender === 'assistant' && msg.meta?.virtualTryOn && (() => {
                        const vto: VirtualTryOnResultDto = msg.meta.virtualTryOn;
                        const vtoItems: TryOnRackItem[] = (vto.products ?? []).map((p) => ({
                          id: p.id,
                          name: p.name,
                          imageUrl: p.imageUrl,
                          minPrice: p.minPrice,
                          shopName: p.shopName,
                          category: p.category,
                        }));
                        const vtoModeCast: VirtualTryOnMode =
                          vto.mode === 'COMPARE_AB'
                            ? 'COMPARE_AB'
                            : vto.mode === 'PERSONAL'
                              ? 'PERSONAL'
                              : 'OUTFIT';
                        const vtoGenderCast: VirtualTryOnGender =
                          vto.gender === 'MALE' || vto.gender === 'FEMALE'
                            ? vto.gender
                            : 'UNISEX';
                        const titleText = tryOnModeLabelVi(vto.mode, vto.usedPersonalPhoto);
                        const subtitleText = `${sceneLabelVi(vto.scene)} · ${
                          vto.usedPersonalPhoto
                            ? 'Ảnh cá nhân (RAM)'
                            : `${vto.gender === 'MALE' ? 'Nam' : vto.gender === 'FEMALE' ? 'Nữ' : 'Unisex'} ${vto.heightCm}cm · ${vto.weightKg}kg`
                        }`;

                        if (!vto.imageDataUrl) {
                          return (
                            <div className="ai-vto-rehydrate-card">
                              <div className="ai-vto-rehydrate-info">
                                <TShirt size={18} weight="duotone" aria-hidden="true" />
                                <div>
                                  <strong>{titleText}</strong>
                                  <span>Ảnh mặc thử từ phiên trước đã giải phóng khỏi bộ nhớ trình duyệt.</span>
                                </div>
                              </div>
                              {vtoItems.length > 0 && (
                                <button
                                  type="button"
                                  className="ai-vto-action-btn is-primary"
                                  disabled={sending}
                                  onClick={() =>
                                    void runVirtualTryOn({
                                      items: vtoItems,
                                      mode: vtoModeCast === 'PERSONAL' ? 'OUTFIT' : vtoModeCast,
                                      scene: (vto.scene as VirtualTryOnScene) || 'STUDIO',
                                      gender: vtoGenderCast,
                                      heightCm: vto.heightCm,
                                      weightKg: vto.weightKg,
                                      personFile: null,
                                    })
                                  }
                                >
                                  <Sparkle size={13} weight="fill" />
                                  <span>Tạo lại ảnh</span>
                                </button>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div className="ai-vto-result-card">
                            <div
                              className={`ai-vto-img-frame ${vto.mode === 'COMPARE_AB' ? 'is-wide' : ''}`}
                              onClick={() =>
                                setLightboxTryOn({
                                  imageUrl: vto.imageDataUrl,
                                  title: titleText,
                                  subtitle: subtitleText,
                                  disclaimer: vto.disclaimer,
                                })
                              }
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setLightboxTryOn({
                                    imageUrl: vto.imageDataUrl,
                                    title: titleText,
                                    subtitle: subtitleText,
                                    disclaimer: vto.disclaimer,
                                  });
                                }
                              }}
                              aria-label="Phóng to ảnh mặc thử AI"
                            >
                              <img
                                src={vto.imageDataUrl}
                                alt={titleText}
                                className="ai-vto-img"
                              />
                              <div className="ai-vto-badges-top">
                                <span className="ai-vto-badge is-mode">{titleText}</span>
                                <span className="ai-vto-badge">{sceneLabelVi(vto.scene)}</span>
                              </div>
                              <span className="ai-vto-zoom-hint">
                                <ArrowsOutSimple size={14} weight="bold" aria-hidden="true" />
                              </span>
                            </div>

                            <div className="ai-vto-toolbar">
                              <button
                                type="button"
                                className="ai-vto-action-btn"
                                onClick={() =>
                                  setLightboxTryOn({
                                    imageUrl: vto.imageDataUrl,
                                    title: titleText,
                                    subtitle: subtitleText,
                                    disclaimer: vto.disclaimer,
                                  })
                                }
                              >
                                <ArrowsOutSimple size={13} weight="bold" />
                                <span>Phóng to</span>
                              </button>
                              <a
                                href={vto.imageDataUrl}
                                download={`mixi-tryon-${vto.scene.toLowerCase()}.jpg`}
                                className="ai-vto-action-btn"
                              >
                                <DownloadSimple size={13} weight="bold" />
                                <span>Tải ảnh</span>
                              </a>
                              {vtoItems.length > 0 && (
                                <div className="ai-vto-scene-switcher">
                                  {TRYON_SCENES.filter((s) => s.code !== vto.scene).map((sc) => (
                                    <button
                                      key={sc.code}
                                      type="button"
                                      className="ai-vto-scene-mini"
                                      disabled={sending}
                                      title={`Đổi bối cảnh sang ${sc.label}`}
                                      onClick={() =>
                                        void runVirtualTryOn({
                                          items: vtoItems,
                                          mode: vtoModeCast,
                                          scene: sc.code,
                                          gender: vtoGenderCast,
                                          heightCm: vto.heightCm,
                                          weightKg: vto.weightKg,
                                        })
                                      }
                                    >
                                      {sc.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <p className="ai-vto-disclaimer">{vto.disclaimer}</p>
                          </div>
                        );
                      })()}

                      {msg.sender === 'assistant' ? (
                        renderInterleavedEditorial(
                          msg.text,
                          cards,
                          (card, key) => {
                            const cardKey = `${msg.id}:${card.id}`;
                            const activeVariant = resolveActiveCardVariant(
                              card,
                              cardKey,
                            );
                            const displayPrice =
                              activeVariant?.sellingPrice ?? card.minPrice;
                            const availableStock =
                              activeVariant !== null
                                ? activeVariant.stock
                                : card.totalStock;
                            const varList = card.variants ?? [];
                            return (
                              <div key={key} className="ai-rec-card">
                                <div className="ai-rec-card-main">
                                  <button
                                    type="button"
                                    className="ai-rec-thumb-btn"
                                    onClick={() => {
                                      onClose();
                                      navigate(`/products/${card.id}`);
                                    }}
                                    aria-label={`Xem ${card.name}`}
                                  >
                                    <img
                                      src={
                                        card.imageUrl ||
                                        resolveCardFallbackImage(card.category)
                                      }
                                      alt={card.name}
                                      className="ai-rec-thumb"
                                    />
                                  </button>
                                  <div className="ai-rec-info">
                                    <div className="ai-rec-top-row">
                                      <span className="ai-rec-shop">{card.shopName}</span>
                                      {typeof card.similarityPercent === 'number' && (
                                        <span className="ai-rec-sim-badge">
                                          Giống {card.similarityPercent}%
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      className="ai-rec-name-btn"
                                      onClick={() => {
                                        onClose();
                                        navigate(`/products/${card.id}`);
                                      }}
                                    >
                                      {card.name}
                                    </button>
                                    <div className="ai-rec-price-row">
                                      <strong className="ai-rec-price">
                                        {formatVnd(displayPrice)}
                                      </strong>
                                      {card.reviewCount > 0 && (
                                        <span className="ai-rec-rating">
                                          <Star size={11} weight="fill" aria-hidden="true" />
                                          {card.trustWeightedRating.toFixed(1)} · Tin cậy{' '}
                                          {card.trustScorePercent}%
                                        </span>
                                      )}
                                    </div>
                                    {card.skuShield && (
                                      <div
                                        className={`ai-rec-shield is-${card.skuShield.status.toLowerCase()}`}
                                      >
                                        {card.skuShield.status === 'WARNING' ? (
                                          <ShieldWarning size={12} weight="fill" />
                                        ) : (
                                          <ShieldCheck size={12} weight="fill" />
                                        )}
                                        <span>{card.skuShield.title}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {varList.length > 1 && (
                                  <div
                                    className="ai-rec-variants"
                                    role="radiogroup"
                                    aria-label={`Chọn phân loại cho ${card.name}`}
                                  >
                                    {varList.slice(0, 6).map((v) => {
                                      const isPicked = activeVariant?.id === v.id;
                                      return (
                                        <button
                                          key={v.id}
                                          type="button"
                                          disabled={v.stock <= 0}
                                          className={`ai-rec-var-pill ${isPicked ? 'is-selected' : ''} ${v.stock <= 0 ? 'is-oos' : ''}`}
                                          onClick={() => {
                                            setSelectedVariantByCard((prev) => ({
                                              ...prev,
                                              [cardKey]: v.id,
                                            }));
                                            setAddedCardIds((prev) => ({
                                              ...prev,
                                              [cardKey]: false,
                                            }));
                                          }}
                                        >
                                          {v.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                <div className="ai-rec-footer">
                                  <div className="ai-rec-actions">
                                    <button
                                      type="button"
                                      className="ai-rec-btn-view"
                                      onClick={() => {
                                        onClose();
                                        navigate(`/products/${card.id}`);
                                      }}
                                    >
                                      Xem chi tiết
                                    </button>
                                    <button
                                      type="button"
                                      className={`ai-rec-btn-cart ${addedCardIds[cardKey] ? 'is-added' : ''}`}
                                      disabled={
                                        availableStock <= 0 ||
                                        addingCardId === cardKey
                                      }
                                      onClick={() =>
                                        void handleQuickAdd(
                                          card,
                                          activeVariant,
                                          cardKey,
                                        )
                                      }
                                    >
                                      <ShoppingCartSimple size={14} weight="bold" />
                                      <span>
                                        {availableStock <= 0
                                          ? 'Hết hàng'
                                          : addingCardId === cardKey
                                            ? 'Đang thêm...'
                                            : addedCardIds[cardKey]
                                              ? 'Đã thêm'
                                              : 'Thêm giỏ'}
                                      </span>
                                    </button>
                                  </div>
                                  {String(card.category).toUpperCase() === 'FASHION' && (
                                    <div className="ai-rec-tryon-row">
                                      <button
                                        type="button"
                                        className="ai-rec-btn-tryon"
                                        disabled={sending}
                                        onClick={() =>
                                          void runVirtualTryOn({
                                            items: [
                                              {
                                                id: card.id,
                                                name: card.name,
                                                imageUrl: card.imageUrl,
                                                minPrice: card.minPrice,
                                                shopName: card.shopName,
                                                category: card.category,
                                              },
                                            ],
                                            mode: tryOnPersonFile ? 'PERSONAL' : 'OUTFIT',
                                          })
                                        }
                                      >
                                        <TShirt size={13} weight="duotone" />
                                        <span>Mặc thử AI</span>
                                      </button>
                                      <button
                                        type="button"
                                        className={`ai-rec-btn-rack ${tryOnRack.some((r) => r.id === card.id) ? 'is-in-rack' : ''}`}
                                        onClick={() => {
                                          toggleRackItem({
                                            id: card.id,
                                            name: card.name,
                                            imageUrl: card.imageUrl,
                                            minPrice: card.minPrice,
                                            shopName: card.shopName,
                                            category: card.category,
                                          });
                                          setTryOnOpen(true);
                                        }}
                                      >
                                        {tryOnRack.some((r) => r.id === card.id) ? (
                                          <>
                                            <Check size={12} weight="bold" />
                                            <span>Đã chọn phối</span>
                                          </>
                                        ) : (
                                          <>
                                            <Plus size={12} weight="bold" />
                                            <span>Phối bộ</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          },
                          (cardId) => {
                            onClose();
                            navigate(`/products/${cardId}`);
                          },
                          Boolean(msg.isStreaming),
                        )
                      ) : (
                        <div className="ai-bubble-text">
                          {renderFormattedLines(msg.text)}
                        </div>
                      )}

                      {/* Verified Web Grounding Sources (Google Search for styling / routine advice) */}
                      {!msg.isStreaming &&
                        msg.meta?.webSources &&
                        msg.meta.webSources.length > 0 && (
                          <div className="ai-web-sources-box">
                            <div className="ai-web-sources-title">
                              <Globe size={13} weight="duotone" aria-hidden="true" />
                              <span>Nguồn kiến thức tham khảo từ Google Search</span>
                            </div>
                            <div className="ai-web-sources-list">
                              {msg.meta.webSources.map((src, sIdx) => (
                                <a
                                  key={`${src.title}-${sIdx}`}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ai-web-source-pill"
                                >
                                  <span>{src.title}</span>
                                  <ArrowSquareOut size={11} weight="bold" aria-hidden="true" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Shopper-friendly Trust Footer + Collapsible 7-Layer Tech Inspector */}
                      {!msg.isStreaming && msg.meta && (
                        <div className="ai-meta-clean-footer">
                          <span className="ai-verified-pill">
                            {msg.meta.blockedByGuardrail ? (
                              <>
                                <WarningCircle size={12} weight="fill" />
                                <span>Đã bảo vệ an toàn thông tin</span>
                              </>
                            ) : msg.meta.webSources && msg.meta.webSources.length > 0 ? (
                              <>
                                <Globe size={12} weight="fill" />
                                <span>MIXI + Google Search</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck size={12} weight="fill" />
                                <span>Dữ liệu xác thực từ MIXI</span>
                              </>
                            )}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Contextual Follow-up Chips */}
                    {msg.sender === 'assistant' &&
                      !msg.isStreaming &&
                      followUps.length > 0 && (
                        <div className="ai-followup-row">
                          {followUps.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              className="ai-followup-chip"
                              disabled={sending}
                              onClick={() => void submitQuestion(chip)}
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })}

              {sending && !messages.some((m) => m.isStreaming) && (
                <div className="ai-bubble-row is-assistant">
                  {activeTryOnJob ? (
                    <div className="ai-bubble is-assistant is-vto-loading">
                      <TryOnLoadingStage job={activeTryOnJob} />
                    </div>
                  ) : (
                    <div className="ai-bubble is-assistant is-typing" role="status">
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                      <span className="ai-typing-label">{progressLabel}</span>
                    </div>
                  )}
                </div>
              )}
              <p className="ai-disclaimer-note">
                Trợ lý AI tư vấn dựa trên dữ liệu xác thực trên sàn; bạn vui lòng kiểm tra lại chi tiết sản phẩm trước khi đặt mua.
              </p>
              <div ref={listEndRef} />
            </div>
          )}
        </div>

        {/* Pending Image Preview Bar */}
        {pendingImagePreview && (
          <div className="ai-pending-img-bar">
            <img src={pendingImagePreview} alt="Ảnh đính kèm" />
            <div className="ai-pending-img-meta">
              <strong>Ảnh tìm kiếm đã chọn</strong>
              <span>Bạn có thể gõ thêm ngân sách (vd: dưới 250k) hoặc bấm Gửi ngay</span>
            </div>
            <button
              type="button"
              className="ai-pending-remove"
              onClick={clearPendingImage}
              aria-label="Xóa ảnh đính kèm"
            >
              <X size={15} weight="bold" />
            </button>
          </div>
        )}

        <footer className="ai-composer">
          {quickPromptsOpen &&
            messages.length > 0 &&
            !tryOnOpen &&
            !pendingImagePreview && (
              <div
                className="ai-quick-prompts-rail"
                role="group"
                aria-label="Câu hỏi gợi ý bấm nhanh"
              >
                {suggestedPromptItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="ai-quick-prompt-pill"
                    title={item.prompt}
                    disabled={sending}
                    onClick={() => void submitQuestion(item.prompt)}
                  >
                    <Sparkle size={12} weight="fill" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          <form className="ai-drawer-form" onSubmit={handleSubmit}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={handleFileSelected}
            />
            <label htmlFor="buyer-ai-input" className="sr-only">
              Nhập câu hỏi cho Trợ lý Mua sắm AI
            </label>
            <input
              id="buyer-ai-input"
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                pendingImageFile
                  ? 'Thêm yêu cầu cho ảnh…'
                  : 'Nhập câu hỏi của bạn…'
              }
              className="ai-drawer-input"
              disabled={sending}
            />
            <button
              type="submit"
              className="ai-send-btn"
              disabled={sending || (!input.trim() && !pendingImageFile)}
              aria-label="Gửi tin nhắn"
            >
              <ArrowUp size={19} weight="bold" aria-hidden="true" />
            </button>
          </form>
          <div className="ai-composer-tools">
            <button
              type="button"
              className={`ai-composer-tool ${pendingImageFile ? 'is-active' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
            >
              <ImageIcon size={16} aria-hidden="true" />
              Tìm bằng ảnh
            </button>
            <button
              type="button"
              className={`ai-composer-tool ${tryOnOpen ? 'is-active' : ''}`}
              onClick={() => setTryOnOpen((value) => !value)}
              aria-expanded={tryOnOpen}
              aria-controls={tryOnOpen ? 'buyer-ai-tryon' : undefined}
            >
              <TShirt size={16} aria-hidden="true" />
              Phòng thử đồ
              {tryOnRack.length > 0 && <span className="ai-tryon-count-pill">{tryOnRack.length}</span>}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                className={`ai-composer-tool ${quickPromptsOpen ? 'is-active' : ''}`}
                onClick={() => setQuickPromptsOpen((value) => !value)}
                aria-expanded={quickPromptsOpen}
              >
                <Sparkle size={15} weight="duotone" aria-hidden="true" />
                <span>Gợi ý câu hỏi</span>
                {quickPromptsOpen ? (
                  <CaretDown size={12} weight="bold" aria-hidden="true" />
                ) : (
                  <CaretUp size={12} weight="bold" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </footer>
      </aside>

      {/* Full-Resolution Virtual Try-On Lightbox */}
      {lightboxTryOn && (
        <div
          ref={lightboxRef}
          className="ai-vto-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh mặc thử AI phóng to"
          onClick={() => setLightboxTryOn(null)}
        >
          <div
            className="ai-vto-lightbox-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ai-vto-lightbox-head">
              <div>
                <strong>{lightboxTryOn.title}</strong>
                <span>{lightboxTryOn.subtitle}</span>
              </div>
              <div className="ai-vto-lightbox-actions">
                <a
                  href={lightboxTryOn.imageUrl}
                  download="mixi-virtual-tryon.jpg"
                  className="ai-vto-action-btn"
                >
                  <DownloadSimple size={14} weight="bold" />
                  <span>Tải ảnh</span>
                </a>
                <button
                  type="button"
                  className="icon-close-btn"
                  onClick={() => setLightboxTryOn(null)}
                  aria-label="Đóng ảnh phóng to"
                >
                  <X size={18} weight="bold" />
                </button>
              </div>
            </div>
            <div className="ai-vto-lightbox-body">
              <img src={lightboxTryOn.imageUrl} alt={lightboxTryOn.title} />
            </div>
            <p className="ai-vto-lightbox-note">{lightboxTryOn.disclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
