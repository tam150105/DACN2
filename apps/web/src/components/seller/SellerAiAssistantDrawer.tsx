import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  Fragment,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowsLeftRight,
  ArrowsOutSimple,
  ArrowUpRight,
  At,
  Camera,
  ChartLineUp,
  Check,
  CheckCircle,
  Globe,
  Lightning,
  Moon,
  PaperPlaneRight,
  PlusCircle,
  Pulse,
  Robot,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  SquaresFour,
  Sun,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { buildShopPath, formatVnd } from '../../services/catalogApi';
import {
  publishSellerReviewReply,
  publishShopDecoration,
  saveShopVouchers,
  SellerProductDto,
  SellerShopDto,
  ShopVoucherDto,
  updateSellerProduct,
  uploadSellerMedia,
} from '../../services/sellerApi';
import {
  ActionProposalDto,
  CompetitiveRadarResponseDto,
  DraftProductListingDto,
  fetchSellerMentions,
  fetchSellerPulse,
  SellerAiInventoryResponseDto,
  SellerCanvasTab,
  SellerListingDoctorResponseDto,
  SellerMentionItemDto,
  SellerPulseResponseDto,
  SellerSidekickChatResponseDto,
  SellerSidekickTab,
  SellerWidgetDto,
  snapImageToSeoListing,
  SnapToListingResponseDto,
  streamSellerSidekickChat,
} from '../../services/sellerSidekickApi';
import { SellerNavSection } from '../../pages/seller/SellerTypes';
import '../../styles/astryx-tokens.css';
import { sanitizeScopedCssClient } from '../../utils/storefrontStudioCodeSync';

export interface SnapPrefillPayload {
  draft: DraftProductListingDto;
  uploadedImageUrls: string[];
}

interface SellerAiAssistantDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  activeSection: SellerNavSection;
  pendingAlertCount: number;
  hideFloatingFab?: boolean;
  onNavigateSection: (section: SellerNavSection) => void;
  onRefreshWorkspace: () => Promise<void>;
  onPrefillNewProduct: (payload: SnapPrefillPayload) => void;
  onSyncAiTool?: (payload: {
    canvasHint?: SellerCanvasTab | null;
    inventorySnapshot?: SellerAiInventoryResponseDto | null;
    playbookProposal?: ActionProposalDto | null;
    listingDoctorSnapshot?: SellerListingDoctorResponseDto | null;
    radarSnapshot?: CompetitiveRadarResponseDto | null;
  }) => void;
}

interface SidekickMessage {
  id: string;
  sender: 'user' | 'assistant' | 'error';
  text: string;
  imagePreviewUrl?: string;
  imageFile?: File;
  mentionedLabels?: string[];
  snapResult?: SnapToListingResponseDto;
  meta?: SellerSidekickChatResponseDto;
  isStreaming?: boolean;
}

const SECTION_LABELS: Record<SellerSidekickTab, string> = {
  overview: 'Trang Tổng quan',
  orders: 'Quản lý Đơn hàng',
  products: 'Quản lý Sản phẩm',
  decoration: 'Trang Trí Shop',
  marketing: 'Mã giảm giá (Marketing)',
  reviews: 'Chăm sóc Đánh giá',
  finance: 'Doanh thu & Tài chính',
  settings: 'Hồ sơ & Vận chuyển',
};

function mapNavToSidekickTab(sec: SellerNavSection): SellerSidekickTab {
  if (
    sec === 'product_new' ||
    sec === 'ai_inventory' ||
    sec === 'ai_inventory_dashboard' ||
    sec === 'ai_optimizer' ||
    sec === 'ai_doctor' ||
    sec === 'ai_radar'
  ) {
    return 'products';
  }
  if (sec === 'ai_playbook' || sec === 'platform_campaigns') return 'marketing';
  if (sec === 'shipping_settings') return 'settings';
  return sec;
}

function renderSimpleMarkdown(line: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: 'var(--typography-fontFamilyCode)',
            fontSize: '0.9em',
            padding: '1px 5px',
            borderRadius: 4,
            background: 'var(--color-surfaceSubtle)',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function RevenueSparkSvg({
  series,
}: {
  series: Array<{ date: string; revenueVnd: number; orderCount: number }>;
}) {
  if (!series || series.length === 0) return null;
  const w = 380;
  const h = 112;
  const padX = 10;
  const padY = 14;
  const maxVal = Math.max(1, ...series.map((d) => d.revenueVnd));
  const points = series.map((d, i) => {
    const x =
      series.length === 1
        ? w / 2
        : padX + (i / (series.length - 1)) * (w - padX * 2);
    const y = h - padY - (d.revenueVnd / maxVal) * (h - padY * 2);
    return { x, y, ...d };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${points[0].x.toFixed(1)},${h - padY} L ${points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' L ')} L ${points[points.length - 1].x.toFixed(1)},${h - padY} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: '100%', height: 112, display: 'block' }}
      role="img"
      aria-label="Biểu đồ xu hướng doanh thu theo ngày"
    >
      <defs>
        <linearGradient id="axRevGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#axRevGrad)" />
      <polyline
        fill="none"
        stroke="#059669"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      {points.map((pt, idx) =>
        pt.revenueVnd > 0 || idx === points.length - 1 ? (
          <circle key={pt.date} cx={pt.x} cy={pt.y} r="3.2" fill="#059669">
            <title>{`${pt.date}: ${formatVnd(pt.revenueVnd)} (${pt.orderCount} đơn)`}</title>
          </circle>
        ) : null,
      )}
    </svg>
  );
}

export function SellerAiAssistantDrawer({
  open,
  onOpen,
  onClose,
  token,
  shop,
  products,
  activeSection,
  pendingAlertCount,
  hideFloatingFab = false,
  onNavigateSection,
  onRefreshWorkspace,
  onPrefillNewProduct,
  onSyncAiTool,
}: SellerAiAssistantDrawerProps) {
  const sidekickTab = useMemo(() => mapNavToSidekickTab(activeSection), [activeSection]);

  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');

  const [pulse, setPulse] = useState<SellerPulseResponseDto | null>(null);
  const [mentions, setMentions] = useState<SellerMentionItemDto[]>([]);
  const [messages, setMessages] = useState<SidekickMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [enableWebSearch, setEnableWebSearch] = useState(false);
  const [selectedMentions, setSelectedMentions] = useState<SellerMentionItemDto[]>([]);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreview, setAttachedPreview] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  const [busyStatus, setBusyStatus] = useState<string | null>(null);
  const [appliedWidgetIds, setAppliedWidgetIds] = useState<Record<string, boolean>>({});
  const [applyingWidgetKey, setApplyingWidgetKey] = useState<string | null>(null);
  const [prefillingMsgId, setPrefillingMsgId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Load Page-Aware Pulse whenever shopId or active tab changes
  useEffect(() => {
    if (!shop?.id) return;
    void fetchSellerPulse(shop.id, sidekickTab).then((res) => {
      if (res) setPulse(res);
    });
  }, [shop?.id, sidekickTab]);

  // Load `@mention` targets when drawer opens or shop changes
  useEffect(() => {
    if (!open || !shop?.id) return;
    void fetchSellerMentions(shop.id).then(setMentions);
  }, [open, shop?.id, products.length]);

  // Reset conversation cleanly when switching between different Mall shops
  useEffect(() => {
    setMessages([]);
    setSelectedMentions([]);
    setAppliedWidgetIds({});
    setActionFeedback(null);
  }, [shop?.id]);

  // Escape key closes `@mention` popover first, then closes drawer
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mentionQuery !== null) {
          setMentionQuery(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mentionQuery, onClose]);

  useEffect(() => {
    if (open) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, busyStatus, open]);

  const filteredMentions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return mentions
      .filter(
        (m) =>
          !selectedMentions.some((sel) => sel.id === m.id) &&
          (!q || m.label.toLowerCase().includes(q) || m.subLabel.toLowerCase().includes(q)),
      )
      .slice(0, 7);
  }, [mentionQuery, mentions, selectedMentions]);

  const handleInputChange = (val: string) => {
    setInputValue(val);
    const atMatch = val.match(/(?:^|\s)@([^\s@]{0,28})$/);
    if (atMatch) {
      setMentionQuery(atMatch[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handlePickMention = (item: SellerMentionItemDto) => {
    setSelectedMentions((prev) => [...prev, item]);
    setInputValue((prev) => prev.replace(/(?:^|\s)@[^\s@]{0,28}$/, ' ').trimStart());
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  const handleAttachImage = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setActionFeedback('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP (<= 5MB).');
      return;
    }
    setAttachedFile(file);
    const url = URL.createObjectURL(file);
    setAttachedPreview(url);
    // Auto-turn on Google Search Grounding for 4-stage Snap-to-SEO
    setEnableWebSearch(true);
  };

  const handleDropOnDrawer = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) handleAttachImage(f);
  };

  const sendMessageOrSnap = async (overridePrompt?: string) => {
    if (!shop?.id || busyStatus) return;
    const rawText = (overridePrompt ?? inputValue).trim();

    // PATH A: Multimodal 4-Stage Snap-to-SEO-Listing (`POST /api/v1/ai/seller/snap-to-listing`)
    if (attachedFile && !overridePrompt) {
      const fileToSend = attachedFile;
      const previewUrl = attachedPreview ?? undefined;
      const note = rawText || 'Lên bài chuẩn SEO Shopee Mall kèm định giá và từ khóa tìm kiếm';
      setInputValue('');
      setAttachedFile(null);
      setAttachedPreview(null);
      setMentionQuery(null);

      const userMsgId = `sk-u-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          sender: 'user',
          text: note,
          imagePreviewUrl: previewUrl,
          imageFile: fileToSend,
        },
      ]);
      setBusyStatus(
        'Đang phân tích hình ảnh, đối chiếu xu hướng tìm kiếm & gợi ý mô tả chuẩn SEO...',
      );

      try {
        const snapRes = await snapImageToSeoListing({
          file: fileToSend,
          shopId: shop.id,
          shopName: shop.name,
          sellerHint: rawText,
          enableWebSearch,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `sk-a-${Date.now()}`,
            sender: 'assistant',
            text: `Đã phân tích ảnh & hoàn tất bản nháp tin đăng chuẩn SEO (**${snapRes.seoBeforeScore} → ${snapRes.seoScore}/100 điểm**). Bạn có thể xem chi tiết 5 tiêu chí và bấm **Điền 1 chạm vào Form Thêm SP** bên dưới:`,
            imageFile: fileToSend,
            snapResult: snapRes,
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `sk-err-${Date.now()}`,
            sender: 'error',
            text: err instanceof Error ? err.message : 'Không thể phân tích ảnh lúc này.',
          },
        ]);
      } finally {
        setBusyStatus(null);
      }
      return;
    }

    // PATH B: Conversational Seller Sidekick Copilot + SSE Streaming
    if (!rawText) return;
    const mentionSnapshot = [...selectedMentions];
    if (!overridePrompt) {
      setInputValue('');
      setSelectedMentions([]);
      setMentionQuery(null);
    }

    const uId = `sk-u-${Date.now()}`;
    const aId = `sk-a-${Date.now() + 1}`;

    setMessages((prev) => [
      ...prev,
      {
        id: uId,
        sender: 'user',
        text: rawText,
        mentionedLabels: mentionSnapshot.map((m) => m.label),
      },
      {
        id: aId,
        sender: 'assistant',
        text: '',
        isStreaming: true,
      },
    ]);
    setBusyStatus('Sidekick đang truy xuất dữ liệu gian hàng...');

    try {
      const finalData = await streamSellerSidekickChat(
        {
          shopId: shop.id,
          message: rawText,
          activeTab: sidekickTab,
          mentionedProductIds: mentionSnapshot
            .filter((m) => m.kind === 'PRODUCT')
            .map((m) => m.id),
          mentionedReviewIds: mentionSnapshot
            .filter((m) => m.kind === 'REVIEW')
            .map((m) => m.id),
          enableWebSearch,
        },
        {
          onStatus: (_step, label) => setBusyStatus(label),
          onMeta: (meta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aId
                  ? {
                      ...m,
                      meta: { ...meta, reply: m.text },
                    }
                  : m,
              ),
            );
          },
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === aId ? { ...m, text: m.text + chunk } : m)),
            );
          },
        },
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === aId
            ? {
                ...m,
                text: finalData.reply,
                meta: finalData,
                isStreaming: false,
              }
            : m,
        ),
      );

      // Sync Chat-Driven AI tool result directly to the main Seller Portal page!
      if (
        finalData.canvasHint ||
        finalData.inventorySnapshot ||
        finalData.playbookProposal ||
        finalData.listingDoctorSnapshot ||
        finalData.radarSnapshot
      ) {
        onSyncAiTool?.({
          canvasHint: finalData.canvasHint,
          inventorySnapshot: finalData.inventorySnapshot,
          playbookProposal: finalData.playbookProposal,
          listingDoctorSnapshot: finalData.listingDoctorSnapshot,
          radarSnapshot: finalData.radarSnapshot,
        });
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aId
            ? {
                ...m,
                sender: 'error',
                text:
                  err instanceof Error
                    ? err.message
                    : 'Không kết nối được tới máy chủ Trợ lý Gian hàng.',
                isStreaming: false,
              }
            : m,
        ),
      );
    } finally {
      setBusyStatus(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessageOrSnap();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessageOrSnap();
    }
  };

  // 1-Tap Human-in-the-loop Execution for Visual Staging Cards (`BR-AH-05`)
  const handleApproveStagingWidget = async (msgId: string, widget: SellerWidgetDto) => {
    const key = `${msgId}-${widget.widgetToken}`;
    if (appliedWidgetIds[key] || applyingWidgetKey || !shop) return;

    setApplyingWidgetKey(key);
    setActionFeedback(null);
    try {
      const payload = widget.actionPayload ?? {};
      if (widget.actionType === 'CREATE_VOUCHER') {
        const newVoucher: ShopVoucherDto = {
          code: payload.code || `SALE${Date.now().toString().slice(-3)}`,
          title: payload.title || 'Ưu đãi từ Seller Sidekick',
          discountType: payload.discountType || 'PERCENT',
          discountValue: payload.discountValue ?? 10,
          maxDiscount: payload.maxDiscount ?? 50000,
          minOrderValue: payload.minOrderValue ?? 299000,
          expiresAt: payload.expiresAt ?? '2026-12-31',
          isActive: true,
        };
        const existing = (shop.vouchers ?? []).filter((v) => v.code !== newVoucher.code);
        await saveShopVouchers(token, [newVoucher, ...existing]);
        await onRefreshWorkspace();
        setActionFeedback(
          `Đã phát hành mã Voucher "${newVoucher.code}" và đồng bộ tự động sang AI Chatbot!`,
        );
      } else if (widget.actionType === 'APPLY_STOREFRONT_THEME') {
        await publishShopDecoration(token, {
          themeColor: payload.themeColor || shop.themeColor || '#18181b',
          logoUrl: shop.logoUrl,
          coverUrl: shop.coverUrl,
          blocks: payload.blocks ?? [],
          pageStyle: payload.pageStyle ?? shop.storefrontLayout?.pageStyle,
          customCss: payload.customCss ?? shop.storefrontLayout?.customCss ?? '',
          composition: payload.composition ?? shop.storefrontLayout?.composition,
        });
        await onRefreshWorkspace();
        setActionFeedback(
          `Đã xuất bản giao diện Trang Trí Shop mới ra trang ${buildShopPath(shop)}!`,
        );
      } else if (widget.actionType === 'PUBLISH_REVIEW_REPLY') {
        if (!payload.reviewId || !payload.replyText) {
          throw new Error('Thiếu mã đánh giá hoặc nội dung phản hồi.');
        }
        await publishSellerReviewReply(token, payload.reviewId, payload.replyText);
        await onRefreshWorkspace();
        setActionFeedback('Đã đăng công khai phản hồi đánh giá lên trang sản phẩm!');
      } else if (widget.actionType === 'UPDATE_PRODUCT_SEO') {
        const targetProd = products.find((p) => p.id === payload.productId);
        if (!targetProd) {
          throw new Error('Không tìm thấy sản phẩm cần tối ưu.');
        }
        await updateSellerProduct(token, targetProd.id, {
          name: payload.name || targetProd.name,
          description: payload.description || targetProd.description,
          category: targetProd.category,
          targetGender: targetProd.targetGender,
          subCategory: targetProd.subCategory ?? undefined,
          images: targetProd.images,
          weightGrams: targetProd.weightGrams,
          status: targetProd.status,
          version: targetProd.version,
          variants: targetProd.variants,
        });
        await onRefreshWorkspace();
        setActionFeedback(`Đã cập nhật nội dung chuẩn SEO cho "${targetProd.name}"!`);
      }
      setAppliedWidgetIds((prev) => ({ ...prev, [key]: true }));
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'Áp dụng thay đổi thất bại, vui lòng thử lại.',
      );
    } finally {
      setApplyingWidgetKey(null);
    }
  };

  const handleStageDecorationDraft = (widget: SellerWidgetDto) => {
    if (!shop || !widget.actionPayload?.blocks?.length) return;
    try {
      sanitizeScopedCssClient(widget.actionPayload.customCss ?? '');
      const detail = { shopId: shop.id, payload: widget.actionPayload };
      sessionStorage.setItem('dacn2_sidekick_decoration_draft', JSON.stringify(detail));
      window.dispatchEvent(new CustomEvent('dacn2:stage-decoration', { detail }));
      onNavigateSection('decoration');
      onClose();
    } catch (error) {
      setActionFeedback(error instanceof Error ? error.message : 'Bản nháp CSS không hợp lệ.');
    }
  };

  // 1-Tap Prefill into Seller Product Creation Form (uploading image to Cloudflare R2 if available)
  const handlePrefillSnapToForm = async (msg: SidekickMessage) => {
    if (!msg.snapResult) return;
    setPrefillingMsgId(msg.id);
    setActionFeedback(null);
    const uploadedUrls: string[] = [];
    if (msg.imageFile) {
      try {
        const r2 = await uploadSellerMedia(token, msg.imageFile, 'products');
        if (r2?.url) uploadedUrls.push(r2.url);
      } catch {
        // Proceed with draft fields even if local R2 upload is skipped
      }
    }
    onPrefillNewProduct({
      draft: msg.snapResult.draftListing,
      uploadedImageUrls: uploadedUrls,
    });
    setPrefillingMsgId(null);
    onClose();
  };

  const renderWidget = (msgId: string, widget: SellerWidgetDto) => {
    const key = `${msgId}-${widget.widgetToken}`;
    const isDone = Boolean(appliedWidgetIds[key]);
    const isBusy = applyingWidgetKey === key;

    if (widget.widgetType === 'REVENUE_SPARK_CHART') {
      return (
        <div key={key} className="ax-widget-card">
          <div className="ax-widget-head">
            <div>
              <h4>
                <ChartLineUp size={16} weight="duotone" color="#059669" />
                <span>{widget.title}</span>
              </h4>
              {widget.subtitle && <p>{widget.subtitle}</p>}
            </div>
          </div>
          {widget.dailySeries && <RevenueSparkSvg series={widget.dailySeries} />}
        </div>
      );
    }

    if (widget.widgetType === 'SKU_SIZE_HEATMAP') {
      const cols = widget.sizeColumns ?? [];
      const rows = widget.heatmapRows ?? [];
      if (rows.length === 0) return null;
      return (
        <div key={key} className="ax-widget-card">
          <div className="ax-widget-head">
            <div>
              <h4>
                <SquaresFour size={16} weight="duotone" color="#d97706" />
                <span>{widget.title}</span>
              </h4>
              {widget.subtitle && <p>{widget.subtitle}</p>}
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="ax-heatmap-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Mẫu / Màu</th>
                  {cols.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.productName}-${r.color}-${i}`}>
                    <td className="ax-hm-label" title={`${r.productName} (${r.color})`}>
                      {r.productName.slice(0, 18)} · {r.color}
                    </td>
                    {cols.map((c) => {
                      const val = r.cells?.[c];
                      if (val === undefined) {
                        return (
                          <td key={c} style={{ textAlign: 'center', opacity: 0.35 }}>
                            —
                          </td>
                        );
                      }
                      const cls =
                        val <= 0 ? 'is-zero' : val <= 5 ? 'is-low' : 'is-ok';
                      return (
                        <td key={c} className={`ax-hm-cell ${cls}`}>
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (widget.widgetType === 'STAGING_DIFF_CARD') {
      return (
        <div key={key} className="ax-widget-card ax-staging-card">
          <div className="ax-widget-head">
            <div>
              <h4>
                <ArrowsLeftRight size={16} weight="bold" color="#059669" />
                <span>{widget.title}</span>
              </h4>
              {widget.subtitle && <p>{widget.subtitle}</p>}
            </div>
          </div>

          <div className="ax-diff-grid">
            {widget.beforeSummary && (
              <div className="ax-diff-box is-before">
                <span className="ax-diff-label">Hiện trạng trước khi đổi</span>
                <div>{widget.beforeSummary}</div>
              </div>
            )}
            {widget.afterSummary && (
              <div className="ax-diff-box is-after">
                <span className="ax-diff-label">Đề xuất mới từ Sidekick (Chờ duyệt)</span>
                <div>{widget.afterSummary}</div>
              </div>
            )}
          </div>

          {widget.actionType === 'APPLY_STOREFRONT_THEME' && (
            <button
              type="button"
              onClick={() => handleStageDecorationDraft(widget)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 'var(--radius-element)',
                border: '1px solid var(--color-borderStrong)',
                background: 'var(--color-surface)',
                color: 'var(--color-textPrimary)',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <ArrowsOutSimple size={14} weight="bold" />
              <span>Mở trong Full-Screen Studio để kéo thả & chỉnh tiếp</span>
            </button>
          )}

          <button
            type="button"
            disabled={isDone || isBusy}
            className={`ax-approve-btn ${isDone ? 'is-done' : ''}`}
            onClick={() => void handleApproveStagingWidget(msgId, widget)}
          >
            {isDone ? (
              <>
                <CheckCircle size={16} weight="fill" />
                <span>Đã phê duyệt & áp dụng thành công</span>
              </>
            ) : (
              <>
                <Check size={15} weight="bold" />
                <span>
                  {isBusy
                    ? 'Đang áp dụng lên hệ thống...'
                    : widget.approveLabel || 'Phê duyệt & Áp dụng ngay'}
                </span>
              </>
            )}
          </button>
        </div>
      );
    }

    return null;
  };

  const renderAssistantBody = (msg: SidekickMessage) => {
    const widgets = msg.meta?.sellerWidgets ?? [];
    const widgetByToken = new Map(widgets.map((w) => [w.widgetToken, w]));
    const lines = msg.text.split('\n');
    const renderedTokens = new Set<string>();

    return (
      <>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {lines.map((rawLine, idx) => {
            const trimmed = rawLine.trim();
            if (!trimmed) return <div key={idx} style={{ height: 3 }} />;

            const tokenMatch = trimmed.match(/^\[\[SELLER_WIDGET:\d+\]\]$/);
            if (tokenMatch) {
              const w = widgetByToken.get(trimmed);
              if (w) {
                renderedTokens.add(trimmed);
                return renderWidget(msg.id, w);
              }
              return null;
            }

            if (trimmed.startsWith('### ')) {
              return (
                <h4
                  key={idx}
                  style={{
                    margin: '6px 0 2px',
                    fontSize: 13.5,
                    fontFamily: 'var(--typography-fontFamilyHeading)',
                  }}
                >
                  {renderSimpleMarkdown(trimmed.slice(4))}
                </h4>
              );
            }
            if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
              return (
                <div key={idx} style={{ paddingLeft: 12, position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 0 }}>•</span>
                  {renderSimpleMarkdown(trimmed.slice(2))}
                </div>
              );
            }
            return <p key={idx} style={{ margin: 0 }}>{renderSimpleMarkdown(rawLine)}</p>;
          })}
        </div>

        {/* Render any remaining widgets not explicitly tokenized inline */}
        {widgets
          .filter((w) => !renderedTokens.has(w.widgetToken))
          .map((w) => renderWidget(msg.id, w))}

        {/* Snap-to-SEO 4-Stage Card */}
        {msg.snapResult && (
          <div className="ax-seo-card" style={{ marginTop: 10 }}>
            <div className="ax-seo-score-banner">
              <div className="ax-seo-ring">
                <strong>{msg.snapResult.seoScore}</strong>
                <small>/100 SEO</small>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: 13 }}>
                  {msg.snapResult.draftListing.name}
                </strong>
                <span style={{ fontSize: 11.5, color: 'var(--color-textSecondary)' }}>
                  Giá đề xuất CLIP:{' '}
                  <strong>{formatVnd(msg.snapResult.draftListing.suggestedPrice)}</strong>{' '}
                  (đối chiếu {msg.snapResult.marketPriceBenchmark.similarCount} SP trên sàn)
                </span>
              </div>
            </div>

            <div className="ax-seo-criteria">
              {msg.snapResult.seoBreakdown.map((c, idx) => (
                <div key={idx} className="ax-seo-crit-row">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {c.passed ? (
                      <CheckCircle size={13} weight="fill" color="#059669" />
                    ) : (
                      <WarningCircle size={13} weight="fill" color="#d97706" />
                    )}
                    <span>{c.criterion}</span>
                  </span>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {c.score}/{c.maxScore}
                  </strong>
                </div>
              ))}
            </div>

            {msg.snapResult.hotSeoKeywords.length > 0 && (
              <div>
                <small
                  style={{
                    display: 'block',
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: 'var(--color-textTertiary)',
                    marginBottom: 4,
                  }}
                >
                  TỪ KHÓA XU HƯỚNG GOOGLE SEARCH & NGÀNH HÀNG:
                </small>
                <div className="ax-kw-chips">
                  {msg.snapResult.hotSeoKeywords.slice(0, 6).map((kw) => (
                    <span key={kw} className="ax-kw-chip">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {msg.snapResult.webSources.length > 0 && (
              <div className="ax-web-sources">
                {msg.snapResult.webSources.map((src, i) => (
                  <a
                    key={`${src.url}-${i}`}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="ax-source-pill"
                  >
                    <Globe size={12} weight="bold" />
                    <span>{src.title}</span>
                    <ArrowUpRight size={11} />
                  </a>
                ))}
              </div>
            )}

            <button
              type="button"
              className="ax-approve-btn"
              disabled={prefillingMsgId === msg.id}
              onClick={() => void handlePrefillSnapToForm(msg)}
            >
              <PlusCircle size={16} weight="fill" />
              <span>
                {prefillingMsgId === msg.id
                  ? 'Đang tải ảnh R2 & mở Form Đăng SP...'
                  : 'Điền 1 chạm sang Form Thêm Sản Phẩm'}
              </span>
            </button>
          </div>
        )}

        {/* Google Search Grounding Sources on normal chat */}
        {msg.meta?.webSources && msg.meta.webSources.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <small
              style={{
                display: 'block',
                fontSize: 10.5,
                fontWeight: 700,
                color: 'var(--color-textTertiary)',
                marginBottom: 5,
              }}
            >
              NGUỒN THỊ TRƯỜNG TỪ GOOGLE SEARCH GROUNDING:
            </small>
            <div className="ax-web-sources">
              {msg.meta.webSources.map((src, i) => (
                <a
                  key={`${src.url}-${i}`}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="ax-source-pill"
                >
                  <Globe size={12} weight="bold" />
                  <span>{src.title}</span>
                  <ArrowUpRight size={11} />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* CTA to jump directly to the spacious Seller Portal AI tool page */}
        {!msg.isStreaming && msg.meta?.canvasHint && (
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="ax-s5-expand-inline-btn"
              onClick={() => {
                const hint = msg.meta?.canvasHint;
                if (hint === 'PLAYBOOK') onNavigateSection('ai_playbook');
                else if (hint === 'INVENTORY') onNavigateSection('ai_inventory');
                else if (hint === 'DOCTOR') onNavigateSection('ai_doctor');
                else if (hint === 'RADAR') onNavigateSection('ai_radar');
                onClose();
              }}
            >
              <ArrowUpRight size={14} weight="bold" />
              <span>
                Xem ngay trang{' '}
                {msg.meta.canvasHint === 'PLAYBOOK'
                  ? 'Tạo chiến dịch'
                  : msg.meta.canvasHint === 'INVENTORY'
                    ? 'Nhập hàng & Tồn kho'
                    : msg.meta.canvasHint === 'DOCTOR'
                      ? 'Tối ưu bài & Đánh giá'
                      : 'So sánh ngành'}
              </span>
            </button>
          </div>
        )}

        {/* Follow-up Suggestion Chips */}
        {!msg.isStreaming &&
          msg.meta?.followUpPrompts &&
          msg.meta.followUpPrompts.length > 0 && (
            <div className="ax-followup-chips" style={{ marginTop: 10 }}>
              {msg.meta.followUpPrompts.map((fp, i) => (
                <button
                  key={i}
                  type="button"
                  className="ax-followup-chip"
                  onClick={() => void sendMessageOrSnap(fp)}
                >
                  {fp}
                </button>
              ))}
            </div>
          )}
      </>
    );
  };

  return (
    <>
      {/* Floating Sidekick Launcher (when Drawer is closed) */}
      {!open && !hideFloatingFab && (
        <button
          type="button"
          className="ax-sidekick-fab no-print"
          onClick={onOpen}
          aria-label="Mở Trợ lý Gian hàng Zendo"
        >
          <span className="ax-fab-icon-ring">
            <Sparkle size={16} weight="fill" />
          </span>
          <span>Trợ lý Shop</span>
          {pendingAlertCount > 0 && (
            <span className="ax-fab-badge">{pendingAlertCount}</span>
          )}
        </button>
      )}

      {/* Astryx Drawer Overlay & Panel */}
      {open && (
        <>
          <div
            className="ax-sidekick-backdrop no-print"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside
            className="ax-sidekick-root no-print"
            data-astryx-theme={themeMode}
            role="dialog"
            aria-label="Trợ lý AI Chủ Shop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDropOnDrawer}
          >
            {/* Header */}
            <header className="ax-sk-header">
              <div className="ax-sk-brand">
                <div className="ax-sk-orb">
                  <Robot size={20} weight="fill" />
                </div>
                <div className="ax-sk-title-wrap">
                  <h3>
                    <span>Trợ lý AI</span>
                    <span className="ax-sk-tag">Chủ shop</span>
                  </h3>
                  <p className="ax-sk-sub">
                    {shop?.name || 'Gian hàng của bạn'}
                  </p>
                </div>
              </div>

              <div className="ax-sk-header-btns">
                <button
                  type="button"
                  className="ax-icon-btn"
                  title={
                    themeMode === 'light'
                      ? 'Chuyển sang Giao diện Tối'
                      : 'Chuyển sang Giao diện Sáng'
                  }
                  onClick={() =>
                    setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))
                  }
                >
                  {themeMode === 'light' ? (
                    <Moon size={16} weight="duotone" />
                  ) : (
                    <Sun size={16} weight="duotone" />
                  )}
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    className="ax-icon-btn"
                    title="Xóa lịch sử cuộc trò chuyện"
                    onClick={() => setMessages([])}
                  >
                    <Trash size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="ax-icon-btn"
                  title="Đóng Trợ lý AI (Esc)"
                  onClick={onClose}
                >
                  <X size={16} weight="bold" />
                </button>
              </div>
            </header>

            <div className="ax-sk-body-layout">
              <div className="ax-s5-center-col">
                {/* Page-Aware Context Strip */}
                <div className="ax-sk-context-bar">
                  <span className="ax-context-pill">
                    <Lightning size={13} weight="fill" color="#059669" />
                    <span>Đang xem:</span>
                    <strong>{SECTION_LABELS[sidekickTab]}</strong>
                  </span>
                  <span style={{ color: 'var(--color-textTertiary)', fontSize: 11 }}>
                    Gõ <strong>@</strong> để chọn nhanh sản phẩm
                  </span>
                </div>

            {actionFeedback && (
              <div
                style={{
                  margin: '10px 16px 0',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-element)',
                  background: 'var(--color-positiveSoft)',
                  border: '1px solid rgba(5,150,105,0.35)',
                  color: 'var(--color-positive)',
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span>{actionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {/* Main Conversation Feed */}
            <div className="ax-sk-feed">
              {/* Proactive Sidekick Pulse Card */}
              {pulse && (
                <section className="ax-pulse-card">
                  <div className="ax-pulse-top">
                    <span className="ax-pulse-kicker">
                      <Pulse size={14} weight="bold" />
                      <span>Tổng quan nhanh · Trực tiếp</span>
                    </span>
                    <small style={{ color: 'var(--color-textTertiary)', fontSize: 10.5 }}>
                      {Math.round(pulse.latencyMs)}ms
                    </small>
                  </div>
                  <p className="ax-pulse-headline">{pulse.headline}</p>

                  <div className="ax-pulse-kpis">
                    <div className="ax-pulse-kpi">
                      <span>Doanh thu 30d</span>
                      <strong>
                        {formatVnd(pulse.quickMetrics.grossRevenueVnd ?? 0)}
                      </strong>
                    </div>
                    <div className="ax-pulse-kpi">
                      <span>Đơn chờ duyệt</span>
                      <strong>{pulse.quickMetrics.pendingConfirmOrders ?? 0}</strong>
                    </div>
                    <div className="ax-pulse-kpi">
                      <span>SKU cạn/hết</span>
                      <strong>{pulse.quickMetrics.lowOrOutSkuCount ?? 0}</strong>
                    </div>
                    <div className="ax-pulse-kpi">
                      <span>Trust Score</span>
                      <strong>{pulse.quickMetrics.avgTrustScorePercent ?? 100}%</strong>
                    </div>
                  </div>

                  {pulse.alerts.length > 0 && (
                    <div className="ax-pulse-alerts">
                      {pulse.alerts.slice(0, 3).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          className={`ax-pulse-alert ${
                            al.severity === 'URGENT'
                              ? 'is-urgent'
                              : al.severity === 'WARNING'
                                ? 'is-warning'
                                : ''
                          }`}
                          onClick={() => {
                            if (al.targetTab) {
                              onNavigateSection(al.targetTab as SellerNavSection);
                            }
                            void sendMessageOrSnap(al.suggestedPrompt);
                          }}
                        >
                          <div className="ax-pulse-alert-text">
                            <strong>{al.title}</strong>
                            <small>{al.detail}</small>
                          </div>
                          <ArrowUpRight size={15} weight="bold" />
                        </button>
                      ))}
                    </div>
                  )}

                  {messages.length === 0 && pulse.contextualPrompts.length > 0 && (
                    <div className="ax-followup-chips">
                      {pulse.contextualPrompts.map((cp, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="ax-followup-chip"
                          onClick={() => void sendMessageOrSnap(cp)}
                        >
                          {cp}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Message Stream */}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`ax-msg-row ${
                    msg.sender === 'user' ? 'is-user' : 'is-assistant'
                  }`}
                >
                  {msg.imagePreviewUrl && (
                    <img
                      src={msg.imagePreviewUrl}
                      alt="Ảnh sản phẩm đính kèm"
                      className="ax-msg-img-preview"
                    />
                  )}
                  {msg.mentionedLabels && msg.mentionedLabels.length > 0 && (
                    <div className="ax-selected-pills">
                      {msg.mentionedLabels.map((lbl, i) => (
                        <span key={i} className="ax-tag-pill">
                          @{lbl.slice(0, 32)}
                        </span>
                      ))}
                    </div>
                  )}
                  <div
                    className="ax-msg-bubble"
                    style={
                      msg.sender === 'error'
                        ? {
                            borderColor: 'var(--color-negative)',
                            color: 'var(--color-negative)',
                          }
                        : undefined
                    }
                  >
                    {msg.sender === 'assistant'
                      ? renderAssistantBody(msg)
                      : msg.text}
                  </div>
                </div>
              ))}

              {busyStatus && (
                <div>
                  <span className="ax-status-pill">
                    <Sparkle size={14} weight="fill" />
                    <span>{busyStatus}</span>
                  </span>
                </div>
              )}

              <div ref={feedEndRef} />
            </div>

            {/* Composer + `@mention` Command Popover */}
            <form className="ax-sk-composer" onSubmit={handleSubmit}>
              {mentionQuery !== null && filteredMentions.length > 0 && (
                <div className="ax-mention-popover" role="listbox">
                  {filteredMentions.map((item) => (
                    <button
                      key={`${item.kind}-${item.id}`}
                      type="button"
                      className="ax-mention-item"
                      onClick={() => handlePickMention(item)}
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt=""
                          className="ax-mention-thumb"
                        />
                      ) : (
                        <span
                          className="ax-mention-thumb"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <ShieldWarning size={16} color="#2563eb" />
                        </span>
                      )}
                      <div className="ax-mention-meta">
                        <strong>{item.label}</strong>
                        <small>{item.subLabel}</small>
                      </div>
                      {item.badge && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background:
                              item.badgeTone === 'SAFE'
                                ? 'var(--color-positiveSoft)'
                                : item.badgeTone === 'URGENT'
                                  ? 'var(--color-negativeSoft)'
                                  : 'var(--color-warningSoft)',
                            color:
                              item.badgeTone === 'SAFE'
                                ? 'var(--color-positive)'
                                : item.badgeTone === 'URGENT'
                                  ? 'var(--color-negative)'
                                  : 'var(--color-warning)',
                          }}
                        >
                          {item.badgeTone === 'SAFE' && (
                            <ShieldCheck
                              size={11}
                              weight="fill"
                              style={{ marginRight: 3, verticalAlign: -1 }}
                            />
                          )}
                          {item.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Selected `@mention` Pills + Attached Image Preview */}
              {(selectedMentions.length > 0 || attachedPreview) && (
                <div className="ax-selected-pills">
                  {attachedPreview && (
                    <span className="ax-tag-pill">
                      <Camera size={13} weight="fill" color="#059669" />
                      <span>Ảnh hàng mới (Snap-to-SEO 4 tầng)</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachedFile(null);
                          setAttachedPreview(null);
                        }}
                        aria-label="Gỡ ảnh"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {selectedMentions.map((m) => (
                    <span key={m.id} className="ax-tag-pill">
                      <span>@{m.label.slice(0, 26)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedMentions((prev) =>
                            prev.filter((x) => x.id !== m.id),
                          )
                        }
                        aria-label={`Gỡ ${m.label}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Tool Toggles: Attach Image, `@` Tag, 🌐 Google Search Grounding */}
              <div className="ax-composer-toolbar">
                <div className="ax-tool-toggles">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      handleAttachImage(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className={`ax-tool-chip ${attachedFile ? 'is-active' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    title="Thả hoặc chọn 1 ảnh hàng mới để chạy 4 tầng AI chuẩn SEO /100"
                  >
                    <Camera size={14} weight="duotone" />
                    <span>Thả ảnh SEO</span>
                  </button>

                  <button
                    type="button"
                    className={`ax-tool-chip ${mentionQuery !== null ? 'is-active' : ''}`}
                    onClick={() => {
                      setMentionQuery((q) => (q === null ? '' : null));
                      textareaRef.current?.focus();
                    }}
                    title="Tag nhanh Sản phẩm hoặc Đánh giá chưa trả lời"
                  >
                    <At size={14} weight="bold" />
                    <span>Tag SP/Review</span>
                  </button>

                  <button
                    type="button"
                    className={`ax-tool-chip ${enableWebSearch ? 'is-active' : ''}`}
                    onClick={() => setEnableWebSearch((v) => !v)}
                    title="Bật/tắt Radar thị trường & từ khóa trực tuyến Google Search Grounding"
                  >
                    <Globe size={14} weight={enableWebSearch ? 'fill' : 'regular'} />
                    <span>Google Search</span>
                  </button>
                </div>
              </div>

              <div className="ax-composer-row">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputValue}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    attachedFile
                      ? 'Nhập ghi chú ngắn (vd: Áo nỉ bông 350gsm form boxy) rồi bấm Gửi...'
                      : 'Hỏi doanh thu, lập chiến dịch Tết, phân bổ 4 triệu nhập hàng hoặc gõ @...'
                  }
                  className="ax-composer-input"
                />
                <button
                  type="submit"
                  className="ax-send-btn"
                  disabled={
                    Boolean(busyStatus) || (!inputValue.trim() && !attachedFile)
                  }
                >
                  <PaperPlaneRight size={16} weight="fill" />
                  <span>{attachedFile ? 'Chấm SEO' : 'Gửi'}</span>
                </button>
              </div>
            </form>
              </div>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
