import { useNavigate } from 'react-router-dom';
import { Scales, Trash, WarningCircle, X } from '@phosphor-icons/react';
import {
  CATEGORY_LABELS,
  formatVnd,
  getProductImageUrl,
} from '../services/catalogApi';
import { MAX_COMPARE_PRODUCTS, useCompareSelection } from '../utils/compareStore';

interface CompareFloatingBarProps {
  notice?: string | null;
  onDismissNotice?: () => void;
}

/**
 * Floating bottom tray (`DAC-29`) allowing up to 3 same-category items to launch `/compare`.
 */
export function CompareFloatingBar({
  notice,
  onDismissNotice,
}: CompareFloatingBarProps) {
  const navigate = useNavigate();
  const { items, activeCategory, remove, clear } = useCompareSelection();

  if (items.length === 0 && !notice) {
    return null;
  }

  const compareHref = `/compare?ids=${items.map((item) => encodeURIComponent(item.id)).join(',')}`;
  const emptySlots = Math.max(0, MAX_COMPARE_PRODUCTS - items.length);

  return (
    <div className="compare-dock-wrap" role="region" aria-label="Thanh chọn so sánh sản phẩm">
      {notice && (
        <div className="compare-dock-alert" role="alert">
          <WarningCircle size={16} weight="fill" aria-hidden="true" />
          <span>{notice}</span>
          {onDismissNotice && (
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="Đóng thông báo so sánh"
            >
              <X size={14} weight="bold" />
            </button>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div className="compare-dock-bar">
          <div className="compare-dock-meta">
            <span className="compare-dock-badge">
              <Scales size={15} weight="fill" aria-hidden="true" />
              <span>Bàn cân AI · {activeCategory ? CATEGORY_LABELS[activeCategory] : ''}</span>
            </span>
            <span className="compare-dock-count">
              Đã chọn <strong>{items.length}/{MAX_COMPARE_PRODUCTS}</strong> sản phẩm cùng ngành
            </span>
          </div>

          <div className="compare-dock-slots">
            {items.map((item) => {
              const minPrice =
                item.variants.length > 0
                  ? Math.min(...item.variants.map((v) => v.sellingPrice))
                  : 0;
              return (
                <div key={item.id} className="compare-slot-chip">
                  <img
                    src={getProductImageUrl(item)}
                    alt=""
                    className="compare-slot-thumb"
                  />
                  <div className="compare-slot-info">
                    <strong>{item.name}</strong>
                    <span>{formatVnd(minPrice)}</span>
                  </div>
                  <button
                    type="button"
                    className="compare-slot-remove"
                    aria-label={`Bỏ ${item.name} khỏi so sánh`}
                    onClick={() => remove(item.id)}
                  >
                    <X size={13} weight="bold" />
                  </button>
                </div>
              );
            })}

            {Array.from({ length: emptySlots }).map((_, idx) => (
              <div key={`empty-${idx}`} className="compare-slot-empty">
                <span>+ Chọn thêm SP cùng ngành</span>
              </div>
            ))}
          </div>

          <div className="compare-dock-actions">
            <button
              type="button"
              className="btn-outline is-sm"
              onClick={clear}
              title="Xóa danh sách so sánh"
            >
              <Trash size={14} weight="regular" aria-hidden="true" />
              <span className="hide-xs">Xóa hết</span>
            </button>

            <button
              type="button"
              className="btn-primary-accent compare-launch-btn"
              disabled={items.length < 2}
              onClick={() => navigate(compareHref)}
              title={
                items.length < 2
                  ? 'Chọn thêm ít nhất 1 sản phẩm cùng ngành nữa'
                  : 'Mở Bàn cân AI Đối đầu'
              }
            >
              <Scales size={16} weight="bold" aria-hidden="true" />
              <span>
                {items.length < 2
                  ? 'Chọn thêm 1 SP'
                  : `So sánh ngay (${items.length})`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
