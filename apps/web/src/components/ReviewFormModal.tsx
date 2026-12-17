import { FormEvent, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Sparkle,
  Star,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  BuyerReviewDto,
  createBuyerReview,
  OrderItemDto,
  ReviewMutationResultDto,
  updateBuyerReview,
} from '../services/orderApi';

interface ReviewFormModalProps {
  open: boolean;
  token: string;
  orderId: string;
  item: OrderItemDto | null;
  existingReview: BuyerReviewDto | null;
  onClose: () => void;
  onSaved: (result: ReviewMutationResultDto) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Rất không hài lòng',
  2: 'Chưa đạt kỳ vọng',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Tuyệt vời',
};

const QUICK_ASPECT_PROMPTS = [
  { label: '+ Chất lượng / Chất liệu', snippet: 'Chất lượng ổn định, chất liệu dễ chịu' },
  { label: '+ Đúng màu / Mô tả', snippet: 'Màu sắc và kích thước chuẩn như mô tả' },
  { label: '+ Đóng gói', snippet: 'Shop đóng gói cẩn thận, nguyên vẹn' },
  { label: '+ Giao hàng', snippet: 'Giao hàng đúng hẹn, shipper thân thiện' },
];

export function ReviewFormModal({
  open,
  token,
  orderId,
  item,
  existingReview,
  onClose,
  onSaved,
}: ReviewFormModalProps) {
  const isEditMode = Boolean(existingReview);
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRating(existingReview?.rating ?? 5);
    setContent(existingReview?.content ?? '');
    setError(null);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, existingReview, item, onClose]);

  if (!open || !item) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!item) return;
    const trimmed = content.trim();
    if (trimmed.length < 3) {
      setError('Vui lòng nhập nhận xét tối thiểu 3 ký tự.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const reviewId = existingReview?.id || existingReview?._id || '';
      const res = isEditMode
        ? await updateBuyerReview(token, reviewId, { rating, content: trimmed })
        : await createBuyerReview(token, {
            orderId,
            orderItemId: item.orderItemId,
            rating,
            content: trimmed,
          });
      onSaved(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể gửi đánh giá lúc này.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="review-form-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
      >
        <button
          type="button"
          className="modal-close-floating"
          onClick={onClose}
          aria-label="Đóng biểu mẫu đánh giá"
        >
          <X size={18} weight="bold" aria-hidden="true" />
        </button>

        <div className="review-modal-head">
          <span className="trust-kicker">
            {isEditMode
              ? 'Chỉnh sửa đánh giá (Còn 1/1 lượt)'
              : 'Đánh giá từ đơn hàng đã mua'}
          </span>
          <h2 id="review-modal-title">
            {isEditMode ? 'Chỉnh sửa Đánh giá Sản phẩm' : 'Viết Đánh giá Sản phẩm'}
          </h2>
        </div>

        <div className="review-item-preview">
          {item.imageUrl && <img src={item.imageUrl} alt={item.productName} />}
          <div>
            <strong>{item.productName}</strong>
            <span>
              Phân loại: <code>{item.skuCode}</code>
            </span>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="review-modal-form">
          <div className="buyer-field">
            <span className="field-label-text">Mức độ hài lòng</span>
            <div className="star-picker-row" role="group" aria-label="Chọn số sao">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= rating;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-pressed={rating === star}
                    aria-label={`${star} sao - ${RATING_LABELS[star]}`}
                    className={`star-pick-btn ${active ? 'is-active' : ''}`}
                    onClick={() => setRating(star)}
                  >
                    <Star
                      size={24}
                      weight={active ? 'fill' : 'regular'}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
              <span className="star-rating-caption">
                {rating}★ · {RATING_LABELS[rating]}
              </span>
            </div>
          </div>

          <div className="buyer-field">
            <label htmlFor="review-content-input">
              Trải nghiệm thực tế về sản phẩm ({content.trim().length}/2000)
            </label>
            <textarea
              id="review-content-input"
              rows={4}
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Ví dụ: Chất vải cotton mềm thoáng, mặc size M vừa vặn, đóng gói cẩn thận và giao nhanh..."
              required
            />
            <div className="review-quick-chips" aria-label="Gợi ý nhanh khía cạnh">
              {QUICK_ASPECT_PROMPTS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className="review-quick-chip"
                  onClick={() =>
                    setContent((prev) => {
                      const base = prev.trim();
                      if (!base) return `${chip.snippet}.`;
                      if (base.includes(chip.snippet)) return prev;
                      return `${base}${base.endsWith('.') ? '' : '.'} ${chip.snippet}.`;
                    })
                  }
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="review-ai-tip">
            <Sparkle size={16} weight="fill" aria-hidden="true" />
            <p>
              Nhận xét chi tiết theo trải nghiệm thực tế (chất liệu, độ bám, đóng gói,
              giao hàng) giúp cộng đồng mua sắm dễ dàng chọn đúng sản phẩm hơn.
            </p>
          </div>

          {error && (
            <div className="buyer-inline-notice is-error" role="alert">
              <WarningCircle size={16} weight="fill" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="review-modal-actions">
            <button type="button" className="btn-outline" onClick={onClose}>
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="btn-primary-accent"
              disabled={submitting}
            >
              <ShieldCheck size={17} weight="fill" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Đang gửi đánh giá...'
                  : isEditMode
                    ? 'Lưu chỉnh sửa (Khóa sau lần này)'
                    : 'Gửi đánh giá xác thực'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
