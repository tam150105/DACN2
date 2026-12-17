import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CaretLeft,
  CaretRight,
  CheckCircle,
  PaperPlaneRight,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Star,
  WarningCircle,
} from '@phosphor-icons/react';
import { SPRINT3_ASPECT_LABELS_VI } from '../../services/catalogApi';
import {
  fetchSellerReviews,
  publishSellerReviewReply,
  requestSellerReviewReplyDraft,
  SellerProductDto,
  SellerReviewItemDto,
  SellerShopDto,
} from '../../services/sellerApi';

interface SellerReviewsTabProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  initialReplyStatus?: 'all' | 'unreplied' | 'replied';
  onUnrepliedChange?: (count: number) => void;
}

const PAGE_SIZE_OPTIONS = [10, 15, 20] as const;

function buildPaginationSlots(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const slots: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) slots.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    slots.push(p);
  }
  if (right < total - 1) slots.push('ellipsis');
  slots.push(total);
  return slots;
}

export function SellerReviewsTab({
  token,
  shop,
  products,
  initialReplyStatus = 'all',
  onUnrepliedChange,
}: SellerReviewsTabProps) {
  const [replyStatus, setReplyStatus] = useState<'all' | 'unreplied' | 'replied'>(
    initialReplyStatus,
  );
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);
  const [productIdFilter, setProductIdFilter] = useState('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(10);
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const [reviews, setReviews] = useState<SellerReviewItemDto[]>([]);
  const [unrepliedCount, setUnrepliedCount] = useState(0);
  const [suspiciousCount, setSuspiciousCount] = useState(0);
  const [sourceTag, setSourceTag] = useState<'api' | 'fallback'>('api');
  const [loading, setLoading] = useState(false);

  const [draftTexts, setDraftTexts] = useState<Record<string, string>>({});
  const [draftModels, setDraftModels] = useState<Record<string, string>>({});
  const [busyDraftId, setBusyDraftId] = useState<string | null>(null);
  const [busyPublishId, setBusyPublishId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    setReplyStatus(initialReplyStatus);
  }, [initialReplyStatus]);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetchSellerReviews(
        token,
        {
          replyStatus,
          rating: ratingFilter > 0 ? ratingFilter : null,
          suspiciousOnly,
          productId: productIdFilter || undefined,
        },
        products,
      );
      setReviews(res.items);
      setUnrepliedCount(res.unrepliedCount);
      setSuspiciousCount(res.suspiciousCount);
      setSourceTag(res.source ?? 'api');
      onUnrepliedChange?.(res.unrepliedCount);

      setDraftTexts((prev) => {
        const next = { ...prev };
        for (const item of res.items) {
          if (next[item.id] === undefined) {
            next[item.id] =
              item.sellerReply?.publishedText ?? item.sellerReply?.draftText ?? '';
          }
        }
        return next;
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được danh sách đánh giá.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, replyStatus, ratingFilter, suspiciousOnly, productIdFilter, products, onUnrepliedChange]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    setCurrentPage(1);
  }, [replyStatus, ratingFilter, suspiciousOnly, productIdFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(reviews.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedReviews = useMemo(
    () => reviews.slice(startIdx, startIdx + pageSize),
    [reviews, startIdx, pageSize],
  );
  const rangeStart = reviews.length === 0 ? 0 : startIdx + 1;
  const rangeEnd = Math.min(reviews.length, startIdx + pageSize);
  const pageSlots = useMemo(
    () => buildPaginationSlots(safePage, totalPages),
    [safePage, totalPages],
  );

  function goToPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === safePage) return;
    setCurrentPage(clamped);
    listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleGenerateAiDraft(review: SellerReviewItemDto) {
    setBusyDraftId(review.id);
    setFeedback(null);
    try {
      const res = await requestSellerReviewReplyDraft(token, review.id, {
        shopName: shop?.name || 'Gian hàng',
        productName: review.productName,
        category: review.category,
        rating: review.rating,
        reviewContent: review.content,
        buyerDisplayName: review.buyerDisplayName,
        policyAndPromotions: shop?.policyAndPromotions || '',
        aspects: review.aiSummary?.aspects ?? [],
      });
      setDraftTexts((prev) => ({ ...prev, [review.id]: res.draftText }));
      setDraftModels((prev) => ({ ...prev, [review.id]: res.modelUsed }));
      setFeedback({
        type: 'ok',
        text: `AI (${res.modelUsed}) đã soạn xong bản nháp phản hồi cho đánh giá của ${review.buyerDisplayName}. Chủ shop kiểm tra/chỉnh sửa trước khi Duyệt đăng nhé!`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tạo được nháp phản hồi AI.',
      });
    } finally {
      setBusyDraftId(null);
    }
  }

  async function handlePublishReply(review: SellerReviewItemDto) {
    const text = (draftTexts[review.id] ?? '').trim();
    if (text.length < 3) {
      setFeedback({
        type: 'err',
        text: 'Nội dung phản hồi cần có tối thiểu 3 ký tự trước khi đăng công khai.',
      });
      return;
    }

    setBusyPublishId(review.id);
    setFeedback(null);
    try {
      const res = await publishSellerReviewReply(token, review.id, text);
      setReviews((prev) =>
        prev.map((item) =>
          item.id === review.id
            ? {
                ...item,
                sellerReply: {
                  ...item.sellerReply,
                  publishedText: res.publishedText,
                  repliedAt: res.repliedAt ?? new Date().toISOString(),
                },
              }
            : item,
        ),
      );
      setFeedback({
        type: 'ok',
        text: `Đã duyệt & đăng công khai phản hồi tới khách hàng ${review.buyerDisplayName} trên trang sản phẩm!`,
      });
      void loadReviews();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Đăng công khai phản hồi thất bại. Vui lòng thử lại.',
      });
    } finally {
      setBusyPublishId(null);
    }
  }

  return (
    <div className="sc-stack-col sc-reviews-tab-root" ref={listTopRef}>
      {sourceTag === 'fallback' && (
        <div className="sc-info-banner">
          <WarningCircle size={17} weight="fill" />
          <span>
            Đang hiển thị danh sách đánh giá tổng hợp từ các sản phẩm trong gian hàng của bạn.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
          role="status"
        >
          {feedback.type === 'ok' ? (
            <CheckCircle size={17} weight="fill" />
          ) : (
            <WarningCircle size={17} weight="fill" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="seller-orders-toolbar">
        <div className="seller-filter-pills">
          {(
            [
              { value: 'all', label: 'Tất cả', count: reviews.length },
              { value: 'unreplied', label: 'Chưa trả lời', count: unrepliedCount },
              {
                value: 'replied',
                label: 'Đã trả lời',
                count: Math.max(0, reviews.length - unrepliedCount),
              },
            ] as const
          ).map((f) => (
            <button
              key={f.value}
              type="button"
              className={`seller-filter-pill ${replyStatus === f.value ? 'is-active' : ''}`}
              onClick={() => setReplyStatus(f.value)}
            >
              <span>{f.label}</span>
              <span className="seller-filter-count">{f.count}</span>
            </button>
          ))}
        </div>

        <div className="seller-toolbar-right">
          <select
            className="sc-input is-sm sc-review-select"
            aria-label="Lọc theo số sao"
            value={ratingFilter}
            onChange={(e) => setRatingFilter(Number(e.target.value))}
          >
            <option value={0}>Mọi số sao</option>
            <option value={5}>5 Sao</option>
            <option value={4}>4 Sao</option>
            <option value={3}>3 Sao</option>
            <option value={2}>2 Sao</option>
            <option value={1}>1 Sao</option>
          </select>

          <select
            className="sc-input is-sm sc-review-select is-product"
            aria-label="Lọc theo sản phẩm"
            value={productIdFilter}
            onChange={(e) => setProductIdFilter(e.target.value)}
          >
            <option value="">Tất cả sản phẩm ({products.length})</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <label className="sc-toggle-label">
            <input
              type="checkbox"
              checked={suspiciousOnly}
              onChange={(e) => setSuspiciousOnly(e.target.checked)}
            />
            <span>Nghi vấn seeding ({suspiciousCount})</span>
          </label>
        </div>
      </div>

      {/* Compact Pagination Info & Page-Size Bar */}
      {reviews.length > 0 && (
        <div className="sc-reviews-meta-bar">
          <span className="sc-reviews-range">
            Hiển thị <strong>{rangeStart}–{rangeEnd}</strong> trên{' '}
            <strong>{reviews.length}</strong> đánh giá · Trang{' '}
            <strong>{safePage}/{totalPages}</strong>
          </span>

          <div className="sc-page-size-group" role="group" aria-label="Số đánh giá mỗi trang">
            <span className="sc-page-size-label">Mỗi trang:</span>
            {PAGE_SIZE_OPTIONS.map((size) => (
              <button
                key={size}
                type="button"
                className={`sc-page-size-btn ${pageSize === size ? 'is-active' : ''}`}
                aria-pressed={pageSize === size}
                onClick={() => setPageSize(size)}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Reviews List */}
      {loading && reviews.length === 0 ? (
        <div className="sc-panel">
          <p className="sc-muted-text">Đang tải danh sách đánh giá khách hàng...</p>
        </div>
      ) : reviews.length === 0 ? (
        <div className="sc-empty-box">
          <Star size={36} weight="duotone" />
          <strong>Chưa có đánh giá nào khớp bộ lọc</strong>
          <p>Các đánh giá mới sau khi khách nhận hàng sẽ tự động hiển thị tại đây.</p>
        </div>
      ) : (
        <div className="sc-stack-col">
          {paginatedReviews.map((rev) => {
            const isSuspicious = Boolean(rev.aiSummary?.isSuspicious);
            const publishedText = rev.sellerReply?.publishedText;
            const draftVal = draftTexts[rev.id] ?? '';

            return (
              <article
                key={rev.id}
                className={`sc-review-card ${isSuspicious ? 'is-suspicious' : ''}`}
              >
                <div className="sc-review-top">
                  <div className="sc-review-prod">
                    {rev.productImageUrl && (
                      <img src={rev.productImageUrl} alt="" className="sc-top-thumb" />
                    )}
                    <div>
                      <strong>{rev.productName}</strong>
                      <span>
                        SKU: <code>{rev.skuCode}</code> · Khách:{' '}
                        <b>{rev.buyerDisplayName}</b>
                      </span>
                    </div>
                  </div>

                  <div className="sc-review-badges">
                    <span className="sc-stars-row" aria-label={`${rev.rating} sao`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          size={14}
                          weight={n <= rev.rating ? 'fill' : 'regular'}
                          color="#f59e0b"
                        />
                      ))}
                    </span>

                    {isSuspicious ? (
                      <span className="seller-badge seller-badge-warning">
                        <ShieldWarning size={13} weight="fill" /> Nghi vấn seeding (c_i ={' '}
                        {(rev.aiSummary?.credibilityWeight ?? 1).toFixed(2)})
                      </span>
                    ) : (
                      <span className="seller-badge seller-badge-success">
                        <ShieldCheck size={13} weight="fill" /> Tin cậy (c_i ={' '}
                        {(rev.aiSummary?.credibilityWeight ?? 1).toFixed(2)})
                      </span>
                    )}
                  </div>
                </div>

                <p className="sc-review-content">“{rev.content}”</p>

                {/* BamiBERT v3 Aspects Pills */}
                {rev.aiSummary && rev.aiSummary.aspects.length > 0 && (
                  <div className="sc-aspect-pills">
                    {rev.aiSummary.aspects.map((a, idx) => (
                      <span
                        key={`${a.aspect}-${idx}`}
                        className={`sc-aspect-pill is-${a.sentiment.toLowerCase()}`}
                      >
                        {SPRINT3_ASPECT_LABELS_VI[a.aspect] ?? a.aspect}:{' '}
                        {a.sentiment === 'POSITIVE'
                          ? 'Khen'
                          : a.sentiment === 'NEGATIVE'
                            ? 'Chê'
                            : 'Trung lập'}
                      </span>
                    ))}
                  </div>
                )}

                {/* Human-in-the-loop Seller Reply Composer (`BR-AH-05`) */}
                <div className="sc-reply-composer">
                  <div className="sc-reply-head">
                    <strong>
                      {publishedText
                        ? 'Phản hồi đã đăng công khai (có thể cập nhật):'
                        : 'Soạn phản hồi của Chủ shop (cần bạn duyệt trước khi hiển thị):'}
                    </strong>
                    {draftModels[reviewIdKey(rev.id)] && (
                      <span className="sc-soft-badge">
                        Nháp từ {draftModels[reviewIdKey(rev.id)]}
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    className="sc-textarea"
                    placeholder="Bấm 'AI Soạn nháp phản hồi' hoặc tự nhập lời cảm ơn / giải đáp cho khách..."
                    value={draftVal}
                    onChange={(e) =>
                      setDraftTexts((prev) => ({
                        ...prev,
                        [rev.id]: e.target.value,
                      }))
                    }
                  />

                  <div className="sc-reply-actions">
                    <button
                      type="button"
                      disabled={busyDraftId === rev.id}
                      className="sc-btn-ai-draft"
                      onClick={() => void handleGenerateAiDraft(rev)}
                    >
                      <Sparkle size={15} weight="fill" aria-hidden="true" />
                      {busyDraftId === rev.id
                        ? 'AI đang soạn...'
                        : 'AI Soạn nháp phản hồi'}
                    </button>

                    <button
                      type="button"
                      disabled={busyPublishId === rev.id || draftVal.trim().length < 3}
                      className="seller-btn-primary"
                      onClick={() => void handlePublishReply(rev)}
                    >
                      <PaperPlaneRight size={15} weight="bold" aria-hidden="true" />
                      {busyPublishId === rev.id
                        ? 'Đang đăng...'
                        : 'Duyệt & Đăng công khai'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Bottom Pagination Controls */}
          {totalPages > 1 && (
            <nav className="sc-reviews-pagination" aria-label="Phân trang đánh giá">
              <span className="sc-reviews-range">
                Hiển thị <strong>{rangeStart}–{rangeEnd}</strong> / {reviews.length} đánh giá
              </span>

              <div className="sc-pagination-controls">
                <button
                  type="button"
                  className="sc-page-nav-btn"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(safePage - 1)}
                >
                  <CaretLeft size={14} weight="bold" aria-hidden="true" />
                  <span>Trước</span>
                </button>

                <div className="sc-page-numbers">
                  {pageSlots.map((slot, idx) =>
                    slot === 'ellipsis' ? (
                      <span key={`el-${idx}`} className="sc-page-ellipsis" aria-hidden="true">
                        …
                      </span>
                    ) : (
                      <button
                        key={slot}
                        type="button"
                        className={`sc-page-num-btn ${safePage === slot ? 'is-active' : ''}`}
                        aria-current={safePage === slot ? 'page' : undefined}
                        onClick={() => goToPage(slot)}
                      >
                        {slot}
                      </button>
                    ),
                  )}
                </div>

                <button
                  type="button"
                  className="sc-page-nav-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(safePage + 1)}
                >
                  <span>Sau</span>
                  <CaretRight size={14} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}

function reviewIdKey(id: string): string {
  return id;
}
