import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle,
  FloppyDisk,
  Plus,
  Sparkle,
  Ticket,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  buildVoucherPolicySummary,
  saveShopVouchers,
  SellerShopDto,
  ShopVoucherDto,
} from '../../services/sellerApi';

interface SellerMarketingTabProps {
  token: string;
  shop: SellerShopDto | null;
  onVouchersSaved: () => Promise<void>;
}

const MAX_VOUCHERS = 10;

const EMPTY_VOUCHER = (): ShopVoucherDto => ({
  code: `SALE${Date.now().toString().slice(-3)}`,
  title: 'Giảm 10% cho đơn từ 300k',
  discountType: 'PERCENT',
  discountValue: 10,
  maxDiscount: 50000,
  minOrderValue: 300000,
  expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10),
  isActive: true,
});

export function SellerMarketingTab({
  token,
  shop,
  onVouchersSaved,
}: SellerMarketingTabProps) {
  const [vouchers, setVouchers] = useState<ShopVoucherDto[]>(
    () => shop?.vouchers ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    setVouchers(shop?.vouchers ?? []);
  }, [shop?.id, shop?.vouchers]);

  const syncedPolicyPreview = useMemo(
    () => buildVoucherPolicySummary(vouchers),
    [vouchers],
  );

  function handleAddVoucher() {
    if (vouchers.length >= MAX_VOUCHERS) {
      setFeedback({
        type: 'err',
        text: `Mỗi gian hàng tối đa ${MAX_VOUCHERS} mã Voucher.`,
      });
      return;
    }
    setVouchers((prev) => [...prev, EMPTY_VOUCHER()]);
  }

  async function handleSaveAll() {
    setSaving(true);
    setFeedback(null);
    try {
      const normalized = vouchers.map((v) => ({
        ...v,
        code: v.code.trim().toUpperCase(),
        title: v.title.trim() || `Ưu đãi ${v.code.trim().toUpperCase()}`,
        discountValue: Math.max(1, Number(v.discountValue) || 1),
        maxDiscount:
          v.discountType === 'PERCENT' && v.maxDiscount
            ? Math.max(1000, Number(v.maxDiscount))
            : null,
        minOrderValue: Math.max(0, Number(v.minOrderValue) || 0),
        expiresAt: v.expiresAt?.trim() || null,
      }));
      await saveShopVouchers(token, normalized);
      await onVouchersSaved();
      setFeedback({
        type: 'ok',
        text: 'Đã lưu danh sách Voucher & đồng bộ ưu đãi cho gian hàng!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không lưu được Voucher. Vui lòng thử lại.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sc-stack-col">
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

      <div className="sc-marketing-grid">
        {/* Left: Voucher Editor List */}
        <section className="sc-panel">
          <div className="sc-panel-head">
            <div>
              <h2>
                <Ticket size={18} weight="fill" color="#e11d48" /> Mã Giảm Giá của Shop (
                {vouchers.length}/{MAX_VOUCHERS})
              </h2>
              <p>
                Tạo thẻ Voucher hiển thị trên <code>/shops/:shopId</code> &amp; tự đồng bộ cho
                AI Chatbot
              </p>
            </div>
            <button
              type="button"
              className="seller-btn-dark"
              onClick={handleAddVoucher}
            >
              <Plus size={14} weight="bold" /> Tạo Voucher mới
            </button>
          </div>

          {vouchers.length === 0 ? (
            <div className="sc-empty-box">
              <Ticket size={34} weight="duotone" />
              <strong>Shop chưa có thẻ Voucher nào</strong>
              <p>Bấm “Tạo Voucher mới” để thêm mã giảm giá kích cầu mua sắm.</p>
            </div>
          ) : (
            <div className="sc-voucher-editor-list">
              {vouchers.map((v, idx) => (
                <div key={idx} className="sc-voucher-edit-card">
                  <div className="sc-voucher-edit-head">
                    <strong>Voucher #{idx + 1}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <label className="sc-toggle-label">
                        <input
                          type="checkbox"
                          checked={v.isActive}
                          onChange={(e) =>
                            setVouchers((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, isActive: e.target.checked }
                                  : item,
                              ),
                            )
                          }
                        />
                        <span>{v.isActive ? 'Đang bật' : 'Tạm tắt'}</span>
                      </label>
                      <button
                        type="button"
                        className="sc-icon-danger-btn"
                        aria-label="Xóa voucher"
                        onClick={() =>
                          setVouchers((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash size={14} weight="bold" />
                      </button>
                    </div>
                  </div>

                  <div className="sc-form-grid">
                    <div className="sc-field">
                      <label>Mã Code (viết liền)</label>
                      <input
                        className="sc-input is-sm"
                        value={v.code}
                        onChange={(e) =>
                          setVouchers((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, code: e.target.value.toUpperCase() }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="sc-field">
                      <label>Tiêu đề hiển thị</label>
                      <input
                        className="sc-input is-sm"
                        value={v.title}
                        onChange={(e) =>
                          setVouchers((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="sc-field">
                      <label>Loại giảm</label>
                      <select
                        className="sc-input is-sm"
                        value={v.discountType}
                        onChange={(e) =>
                          setVouchers((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    discountType: e.target.value as 'PERCENT' | 'FIXED',
                                    maxDiscount:
                                      e.target.value === 'FIXED'
                                        ? null
                                        : (item.maxDiscount ?? 50000),
                                  }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="PERCENT">Theo phần trăm (%)</option>
                        <option value="FIXED">Số tiền cố định (₫)</option>
                      </select>
                    </div>

                    <div className="sc-field">
                      <label>
                        {v.discountType === 'PERCENT' ? 'Mức giảm (%)' : 'Mức giảm (₫)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        className="sc-input is-sm"
                        value={v.discountValue}
                        onChange={(e) =>
                          setVouchers((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, discountValue: Number(e.target.value) }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>

                    {v.discountType === 'PERCENT' && (
                      <div className="sc-field">
                        <label>Giảm tối đa (₫)</label>
                        <input
                          type="number"
                          min={0}
                          placeholder="VD: 50000 (trống = không giới hạn)"
                          className="sc-input is-sm"
                          value={v.maxDiscount ?? ''}
                          onChange={(e) =>
                            setVouchers((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      maxDiscount:
                                        e.target.value === ''
                                          ? null
                                          : Math.max(0, Number(e.target.value)),
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      </div>
                    )}

                    <div className="sc-field">
                      <label>Đơn tối thiểu (₫)</label>
                      <input
                        type="number"
                        min={0}
                        className="sc-input is-sm"
                        value={v.minOrderValue}
                        onChange={(e) =>
                          setVouchers((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, minOrderValue: Number(e.target.value) }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="sc-field">
                      <label>Hạn sử dụng</label>
                      <input
                        type="date"
                        className="sc-input is-sm"
                        value={v.expiresAt ?? ''}
                        onChange={(e) =>
                          setVouchers((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, expiresAt: e.target.value || null }
                                : item,
                            ),
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="sc-form-footer-bar">
            <span className="sc-muted-text">
              Lưu ý: Chỉ voucher trạng thái “Đang bật” mới hiển thị tới khách hàng.
            </span>
            <button
              type="button"
              disabled={saving}
              className="seller-btn-primary"
              onClick={() => void handleSaveAll()}
            >
              <FloppyDisk size={16} weight="bold" />
              {saving ? 'Đang lưu Voucher...' : 'Lưu Voucher & Đồng bộ AI'}
            </button>
          </div>
        </section>

        {/* Right: Storefront Card Preview + Synced AI Policy */}
        <aside className="sc-stack-col">
          <section className="sc-panel">
            <h3>Xem trước Thẻ Voucher phía Khách hàng</h3>
            <div className="sc-voucher-preview-list">
              {vouchers
                .filter((v) => v.isActive)
                .map((v, idx) => (
                  <div key={`${v.code}-${idx}`} className="sc-voucher-ticket">
                    <div className="sc-voucher-ticket-left">
                      <strong>
                        {v.discountType === 'PERCENT'
                          ? `-${v.discountValue}%`
                          : `-${formatVnd(v.discountValue)}`}
                      </strong>
                      <span>Đơn từ {formatVnd(v.minOrderValue)}</span>
                    </div>
                    <div className="sc-voucher-ticket-right">
                      <code>{v.code}</code>
                      <strong>{v.title}</strong>
                      <small>HSD: {v.expiresAt || 'Không giới hạn'}</small>
                    </div>
                  </div>
                ))}
              {vouchers.filter((v) => v.isActive).length === 0 && (
                <p className="sc-muted-text">Không có voucher đang hoạt động.</p>
              )}
            </div>
          </section>

          <section className="sc-panel sc-ai-sync-box">
            <h3>
              <Sparkle size={16} weight="fill" color="#e11d48" /> Chuỗi sự thật đồng bộ cho AI
              Chatbot
            </h3>
            <p className="sc-muted-text">
              Trợ lý AI Chatbot sẽ đọc chính xác văn bản dưới đây trong{' '}
              <code>policyAndPromotions</code> để không bao giờ bịa khuyến mãi:
            </p>
            <div className="sc-synced-policy-box">{syncedPolicyPreview}</div>
          </section>
        </aside>
      </div>
    </div>
  );
}
