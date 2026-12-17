import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowClockwise,
  ArrowSquareOut,
  CheckCircle,
  Clock,
  Crown,
  Flame,
  Lightning,
  Lock,
  Megaphone,
  ShieldCheck,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  CAMPAIGN_ITEM_STATUS_LABELS_VI,
  CAMPAIGN_STATUS_LABELS_VI,
  fetchSellerCampaignWorkspace,
  nominateSellerProductForCampaign,
  SellerCampaignWorkspaceDto,
  withdrawSellerCampaignNomination,
} from '../../services/campaignApi';
import { formatVnd } from '../../services/catalogApi';

interface SellerPlatformCampaignsTabProps {
  token: string;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SellerPlatformCampaignsTab({ token }: SellerPlatformCampaignsTabProps) {
  const [workspace, setWorkspace] = useState<SellerCampaignWorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'campaigns' | 'nominations'>('campaigns');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { slotId: string; price: string; quota: string }>
  >({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSellerCampaignWorkspace(token);
      setWorkspace(data);
      setSelectedCampaignId((prev) =>
        prev && data.campaigns.some((c) => c.id === prev)
          ? prev
          : data.campaigns.find((c) => c.canRegister)?.id ?? data.campaigns[0]?.id ?? null,
      );
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được Chiến dịch của Sàn.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const activeCampaign =
    workspace?.campaigns.find((c) => c.id === selectedCampaignId) ?? null;

  function getDraft(productId: string, suggestedPrice: number, totalStock: number) {
    return (
      drafts[productId] ?? {
        slotId: activeCampaign?.flashSlots[0]?.slotId ?? 'ALL_DAY',
        price: suggestedPrice > 0 ? String(suggestedPrice) : '',
        quota: String(Math.min(Math.max(5, Math.floor(totalStock / 2)), totalStock || 10)),
      }
    );
  }

  function updateDraft(
    productId: string,
    patch: Partial<{ slotId: string; price: string; quota: string }>,
    suggestedPrice: number,
    totalStock: number,
  ) {
    setDrafts((prev) => ({
      ...prev,
      [productId]: {
        ...getDraft(productId, suggestedPrice, totalStock),
        ...patch,
      },
    }));
  }

  async function handleNominate(
    campaignId: string,
    productId: string,
    suggestedPrice: number,
    totalStock: number,
  ) {
    const d = getDraft(productId, suggestedPrice, totalStock);
    const key = `${campaignId}:${productId}`;
    setBusyKey(key);
    setNotice(null);
    try {
      await nominateSellerProductForCampaign(token, campaignId, {
        productId,
        slotId: d.slotId,
        campaignPrice: Number(d.price),
        quotaLimit: Number(d.quota),
      });
      setNotice({
        type: 'ok',
        text: 'Đã gửi hồ sơ sản phẩm tham gia chiến dịch! Đang chờ Admin sàn kiểm duyệt.',
      });
      await loadWorkspace();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Đăng ký sản phẩm thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleWithdraw(itemId: string) {
    setBusyKey(itemId);
    setNotice(null);
    try {
      await withdrawSellerCampaignNomination(token, itemId);
      setNotice({ type: 'ok', text: 'Đã rút hồ sơ đăng ký khỏi hàng đợi duyệt.' });
      await loadWorkspace();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể rút hồ sơ.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  if (loading && !workspace) {
    return (
      <div className="sc-card" style={{ padding: 24 }}>
        <p style={{ margin: 0, color: '#6b7280' }}>Đang tải danh sách Chiến dịch của Sàn...</p>
      </div>
    );
  }

  const shop = workspace?.shop;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header Banner */}
      <div
        className="sc-card"
        style={{
          padding: '18px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Megaphone size={21} weight="duotone" color="#2563eb" />
            <span>Chiến dịch của Sàn Zendo</span>
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Đăng ký sản phẩm vào các khung giờ Flash Sale &amp; Mega Sale của sàn. Hệ thống tự động kiểm tra{' '}
            <strong>độ tin cậy sản phẩm</strong> và áp dụng <strong>khóa sửa giá</strong> trước khi chương trình mở bán.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {shop && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 12px',
                borderRadius: 10,
                background: '#f5f9ff',
                border: '1px solid #dce7f5',
                fontSize: 12.5,
              }}
            >
              {shop.badge === 'MALL' && (
                <span style={{ background: '#2563eb', color: '#fff', padding: '2px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Crown size={11} weight="fill" /> Mall
                </span>
              )}
              {shop.badge === 'PREFERRED' && (
                <span style={{ background: '#fef3c7', color: '#92400e', padding: '2px 7px', borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                  Yêu thích
                </span>
              )}
              <strong>{shop.shopName}</strong>
              <span style={{ color: '#64748b' }}>·</span>
              <span style={{ color: shop.penaltyPoints <= 3 ? '#047857' : '#b45309', fontWeight: 700 }}>
                Điểm phạt: {shop.penaltyPoints}
              </span>
            </div>
          )}
          <button
            type="button"
            className="sc-btn sc-btn-outline"
            onClick={() => void loadWorkspace()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ArrowClockwise size={14} /> Làm mới
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          style={{
            padding: '11px 14px',
            borderRadius: 10,
            border: `1px solid ${notice.type === 'ok' ? '#a7f3d0' : '#fecaca'}`,
            background: notice.type === 'ok' ? '#ecfdf5' : '#fef2f2',
            color: notice.type === 'ok' ? '#065f46' : '#991b1b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {notice.type === 'ok' ? <CheckCircle size={17} weight="fill" /> : <WarningCircle size={17} weight="fill" />}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            style={{ background: 'transparent', border: 0, cursor: 'pointer', fontWeight: 700, color: 'inherit' }}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className={`sc-btn ${view === 'campaigns' ? 'sc-btn-primary' : 'sc-btn-outline'}`}
          onClick={() => setView('campaigns')}
        >
          Chiến dịch đang mở ({workspace?.campaigns.length ?? 0})
        </button>
        <button
          type="button"
          className={`sc-btn ${view === 'nominations' ? 'sc-btn-primary' : 'sc-btn-outline'}`}
          onClick={() => setView('nominations')}
        >
          Hồ sơ đã nộp của Shop ({workspace?.myNominations.length ?? 0})
        </button>
      </div>

      {view === 'campaigns' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(290px, 340px) 1fr', gap: 18, alignItems: 'start' }}>
          {/* Left: Campaign Selector List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(workspace?.campaigns ?? []).length === 0 ? (
              <div className="sc-card" style={{ padding: 20, color: '#64748b', fontSize: 13 }}>
                Hiện chưa có chiến dịch toàn sàn nào đang mở đăng ký.
              </div>
            ) : (
              (workspace?.campaigns ?? []).map((camp) => {
                const isSelected = camp.id === selectedCampaignId;
                return (
                  <button
                    key={camp.id}
                    type="button"
                    onClick={() => setSelectedCampaignId(camp.id)}
                    style={{
                      padding: 0,
                      borderRadius: 12,
                      overflow: 'hidden',
                      border: isSelected ? '2px solid #2563eb' : '1px solid #e2e8f0',
                      background: '#fff',
                      textAlign: 'left',
                      cursor: 'pointer',
                      boxShadow: isSelected ? '0 8px 20px rgba(37, 99, 235, 0.14)' : 'none',
                    }}
                  >
                    <div
                      style={{
                        position: 'relative',
                        height: 92,
                        padding: '10px 12px',
                        color: '#fff',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        background: '#1e3a8a',
                      }}
                    >
                      {camp.bannerImageUrl && (
                        <img
                          src={camp.bannerImageUrl}
                          alt=""
                          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'right center' }}
                        />
                      )}
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(90deg, rgba(24,10,20,0.9) 0%, rgba(24,10,20,0.45) 100%)',
                        }}
                      />
                      <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a', textTransform: 'uppercase' }}>
                          {camp.badgeText}
                        </span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: camp.canRegister ? '#10b981' : 'rgba(255,255,255,0.2)',
                            color: '#fff',
                          }}
                        >
                          {CAMPAIGN_STATUS_LABELS_VI[camp.status]}
                        </span>
                      </div>
                      <strong style={{ position: 'relative', zIndex: 1, fontSize: 14, lineHeight: 1.25 }}>
                        {camp.name}
                      </strong>
                    </div>

                    <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: '#475569' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>SP đủ chuẩn: <strong style={{ color: '#047857' }}>{camp.eligibleProductCount}</strong></span>
                        <span>Shop đã nộp: <strong style={{ color: '#2563eb' }}>{camp.myNominatedCount}</strong></span>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        Hạn nộp: {formatDate(camp.registrationEndsAt)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Active Campaign Rules + Product Nomination Matrix */}
          {activeCampaign ? (
            <div className="sc-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17 }}>{activeCampaign.name}</h3>
                  <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 3 }}>
                    Thời gian chạy: <strong>{formatDate(activeCampaign.startsAt)}</strong> →{' '}
                    <strong>{formatDate(activeCampaign.endsAt)}</strong>
                  </div>
                </div>
                <Link
                  to={`/campaigns/${activeCampaign.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="sc-btn sc-btn-outline"
                  style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <ArrowSquareOut size={14} /> Xem Trang Đích
                </Link>
              </div>

              {/* Eligibility Rules Bar */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#f5f9ff',
                  border: '1px solid #dce7f5',
                  fontSize: 12,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, color: '#2563eb' }}>
                  <ShieldCheck size={14} weight="fill" /> Độ tin cậy ≥ {activeCampaign.rules.minTrustScorePct}%
                </span>
                <span>·</span>
                <span>Giảm tối thiểu <strong>{activeCampaign.rules.minDiscountPct}%</strong></span>
                <span>·</span>
                <span>Điểm phạt ≤ <strong>{activeCampaign.rules.maxPenaltyPoints}</strong></span>
                <span>·</span>
                <span>Tồn kho ≥ <strong>{activeCampaign.rules.minStockPerItem}</strong></span>
                <span>·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#b45309', fontWeight: 700 }}>
                  <Lock size={13} /> Khóa sửa giá {activeCampaign.lockPriceBeforeHours}h trước khi mở bán
                </span>
              </div>

              {/* Product Nomination Table */}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', fontSize: 11.5, color: '#64748b' }}>
                      <th style={{ padding: '10px 10px' }}>Sản phẩm &amp; Độ tin cậy</th>
                      <th style={{ padding: '10px 10px' }}>Giá gốc / Tồn</th>
                      <th style={{ padding: '10px 10px' }}>Khung giờ Flash Sale</th>
                      <th style={{ padding: '10px 10px' }}>Giá Chiến dịch (₫)</th>
                      <th style={{ padding: '10px 10px' }}>Suất bán</th>
                      <th style={{ padding: '10px 10px', textAlign: 'right' }}>Trạng thái / Nộp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeCampaign.products.map((prod) => {
                      const d = getDraft(prod.productId, prod.suggestedMaxCampaignPrice, prod.totalStock);
                      const livePct =
                        prod.originalPrice > 0 && Number(d.price) > 0
                          ? Math.round(((prod.originalPrice - Number(d.price)) / prod.originalPrice) * 100)
                          : 0;
                      const key = `${activeCampaign.id}:${prod.productId}`;
                      const nom = prod.existingNomination;

                      return (
                        <tr key={prod.productId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '10px 10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                              {prod.image && (
                                <img
                                  src={prod.image}
                                  alt=""
                                  style={{ width: 40, height: 40, borderRadius: 7, objectFit: 'cover', border: '1px solid #e2e8f0', flex: 'none' }}
                                />
                              )}
                              <div>
                                <div style={{ fontWeight: 700, fontSize: 12.5 }}>{prod.name}</div>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 3, flexWrap: 'wrap' }}>
                                  <span
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: 999,
                                      background: prod.trustScorePct >= activeCampaign.rules.minTrustScorePct ? '#ecfdf5' : '#fef2f2',
                                      color: prod.trustScorePct >= activeCampaign.rules.minTrustScorePct ? '#047857' : '#b91c1c',
                                    }}
                                  >
                                    Tin cậy {prod.trustScorePct}%
                                  </span>
                                  {prod.priceLock && (
                                    <span style={{ fontSize: 11, fontWeight: 700, color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                      <Lock size={11} /> Đang khóa giá T-{prod.priceLock.lockPriceBeforeHours}h
                                    </span>
                                  )}
                                </div>
                                {!prod.eligible && prod.reasons.length > 0 && (
                                  <div style={{ fontSize: 11, color: '#b91c1c', marginTop: 3 }}>
                                    {prod.reasons.join(' ')}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: 700 }}>{formatVnd(prod.originalPrice)}</div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>Kho: {prod.totalStock}</div>
                          </td>
                          <td style={{ padding: '10px 10px' }}>
                            {nom ? (
                              <span style={{ fontWeight: 600, fontSize: 12 }}>
                                {nom.slotId === 'ALL_DAY' ? 'Toàn chiến dịch' : `Flash ${nom.slotId}`}
                              </span>
                            ) : (
                              <select
                                disabled={!prod.eligible || !activeCampaign.canRegister}
                                value={d.slotId}
                                onChange={(e) =>
                                  updateDraft(prod.productId, { slotId: e.target.value }, prod.suggestedMaxCampaignPrice, prod.totalStock)
                                }
                                style={{ padding: '6px 8px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12 }}
                              >
                                <option value="ALL_DAY">Toàn chiến dịch</option>
                                {activeCampaign.flashSlots.map((s) => (
                                  <option key={s.slotId} value={s.slotId}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td style={{ padding: '10px 10px' }}>
                            {nom ? (
                              <div>
                                <strong style={{ color: '#2563eb' }}>{formatVnd(nom.campaignPrice)}</strong>
                                <span style={{ marginLeft: 5, fontSize: 11, fontWeight: 700, color: '#2563eb' }}>
                                  (-{nom.discountPct}%)
                                </span>
                              </div>
                            ) : (
                              <div>
                                <input
                                  type="number"
                                  disabled={!prod.eligible || !activeCampaign.canRegister}
                                  value={d.price}
                                  onChange={(e) =>
                                    updateDraft(prod.productId, { price: e.target.value }, prod.suggestedMaxCampaignPrice, prod.totalStock)
                                  }
                                  style={{ width: 105, padding: '6px 8px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12.5 }}
                                />
                                {livePct > 0 && (
                                  <div style={{ fontSize: 11, color: livePct >= activeCampaign.rules.minDiscountPct ? '#047857' : '#b91c1c', fontWeight: 700 }}>
                                    Giảm {livePct}% {livePct < activeCampaign.rules.minDiscountPct ? `(cần ≥${activeCampaign.rules.minDiscountPct}%)` : '✓'}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '10px 10px' }}>
                            {nom ? (
                              <span>
                                <strong>{nom.soldCount}</strong> / {nom.quotaLimit}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={1}
                                max={prod.totalStock || 1}
                                disabled={!prod.eligible || !activeCampaign.canRegister}
                                value={d.quota}
                                onChange={(e) =>
                                  updateDraft(prod.productId, { quota: e.target.value }, prod.suggestedMaxCampaignPrice, prod.totalStock)
                                }
                                style={{ width: 68, padding: '6px 8px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12.5 }}
                              />
                            )}
                          </td>
                          <td style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {nom ? (
                              <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                                <span
                                  style={{
                                    padding: '3px 9px',
                                    borderRadius: 999,
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    background:
                                      nom.status === 'APPROVED'
                                        ? '#ecfdf5'
                                        : nom.status === 'PENDING'
                                          ? '#fef3c7'
                                          : '#fef2f2',
                                    color:
                                      nom.status === 'APPROVED'
                                        ? '#047857'
                                        : nom.status === 'PENDING'
                                          ? '#b45309'
                                          : '#b91c1c',
                                  }}
                                >
                                  {CAMPAIGN_ITEM_STATUS_LABELS_VI[nom.status]}
                                </span>
                                {nom.reviewNote && (
                                  <span style={{ fontSize: 11, color: '#64748b', maxWidth: 160, whiteSpace: 'normal', textAlign: 'right' }}>
                                    {nom.reviewNote}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="sc-btn sc-btn-primary"
                                disabled={!prod.eligible || !activeCampaign.canRegister || busyKey === key}
                                onClick={() =>
                                  void handleNominate(
                                    activeCampaign.id,
                                    prod.productId,
                                    prod.suggestedMaxCampaignPrice,
                                    prod.totalStock,
                                  )
                                }
                                style={{ fontSize: 12, padding: '6px 12px' }}
                              >
                                <Lightning size={13} weight="fill" /> {busyKey === key ? 'Đang gửi...' : 'Nộp duyệt'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {view === 'nominations' && (
        <div className="sc-card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flame size={18} weight="duotone" color="#2563eb" />
            <span>Tất cả hồ sơ đăng ký Chiến dịch của Shop</span>
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', fontSize: 11.5, color: '#64748b' }}>
                  <th style={{ padding: '10px' }}>Sản phẩm</th>
                  <th style={{ padding: '10px' }}>Chiến dịch &amp; Khung giờ</th>
                  <th style={{ padding: '10px' }}>Giá Deal</th>
                  <th style={{ padding: '10px' }}>Tiến độ suất</th>
                  <th style={{ padding: '10px' }}>Trạng thái &amp; Khóa giá</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {(workspace?.myNominations ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 26, textAlign: 'center', color: '#64748b' }}>
                      Shop chưa nộp sản phẩm nào tham gia chiến dịch sàn.
                    </td>
                  </tr>
                ) : (
                  (workspace?.myNominations ?? []).map((n) => (
                    <tr key={n.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px', fontWeight: 700 }}>{n.productName}</td>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 600 }}>{n.campaignName}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          {n.slotId === 'ALL_DAY' ? 'Deal toàn chiến dịch' : `Flash Sale ${n.slotId}`}
                        </div>
                      </td>
                      <td style={{ padding: '10px' }}>
                        <span style={{ textDecoration: 'line-through', color: '#94a3b8', fontSize: 12, marginRight: 6 }}>
                          {formatVnd(n.originalPrice)}
                        </span>
                        <strong style={{ color: '#2563eb' }}>{formatVnd(n.campaignPrice)}</strong> (-{n.discountPct}%)
                      </td>
                      <td style={{ padding: '10px' }}>
                        <strong>{n.soldCount}</strong> / {n.quotaLimit}
                      </td>
                      <td style={{ padding: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 700,
                              background:
                                n.status === 'APPROVED'
                                  ? '#ecfdf5'
                                  : n.status === 'PENDING'
                                    ? '#fef3c7'
                                    : '#fef2f2',
                              color:
                                n.status === 'APPROVED'
                                  ? '#047857'
                                  : n.status === 'PENDING'
                                    ? '#b45309'
                                    : '#b91c1c',
                            }}
                          >
                            {CAMPAIGN_ITEM_STATUS_LABELS_VI[n.status]}
                          </span>
                          {n.isPriceLocked && (
                            <span style={{ fontSize: 11, color: '#b45309', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Lock size={12} /> Khóa giá T-24h
                            </span>
                          )}
                        </div>
                        {n.reviewNote && (
                          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 3 }}>
                            Phản hồi Admin: {n.reviewNote}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px', textAlign: 'right' }}>
                        {n.status === 'PENDING' ? (
                          <button
                            type="button"
                            className="sc-btn sc-btn-outline"
                            disabled={busyKey === n.id}
                            onClick={() => void handleWithdraw(n.id)}
                            style={{ fontSize: 12, padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <Trash size={13} /> Rút hồ sơ
                          </button>
                        ) : (
                          <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                            <Clock size={12} style={{ verticalAlign: -2 }} /> Đã chốt
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
