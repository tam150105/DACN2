import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Eye,
  EyeSlash,
  FlagBanner,
  Lock,
  MagnifyingGlass,
  ShieldCheck,
  Star,
  WarningCircle,
} from '@phosphor-icons/react';
import { SPRINT3_ASPECT_LABELS_VI } from '../../services/catalogApi';
import {
  AdminCaseDto,
  AdminReviewQueueItemDto,
  fetchAdminReviewQueue,
  moderateAdminReviewQuick,
  REASON_CODE_LABELS_VI,
  REASON_CODES,
  ReasonCode,
  TargetType,
} from '../../services/adminApi';
import { AdminCasesTab } from './AdminCasesTab';

interface AdminReviewQueueTabProps {
  token: string;
  cases: AdminCaseDto[];
  selectedCaseId: string | null;
  prefillNewCase: { targetType: TargetType; targetId: string } | null;
  onSelectCaseId: (caseId: string | null) => void;
  onClearPrefill: () => void;
  onMutated: () => void | Promise<void>;
}

export function AdminReviewQueueTab({
  token,
  cases,
  selectedCaseId,
  prefillNewCase,
  onSelectCaseId,
  onClearPrefill,
  onMutated,
}: AdminReviewQueueTabProps) {
  const [mode, setMode] = useState<'queue' | 'cases'>(() =>
    selectedCaseId || prefillNewCase ? 'cases' : 'queue',
  );
  const [filter, setFilter] = useState<'FLAGGED_PENDING' | 'HIDDEN' | 'CLEARED' | 'ALL'>('FLAGGED_PENDING');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<AdminReviewQueueItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [reasonCode, setReasonCode] = useState<ReasonCode>('REVIEW_SPAM');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (selectedCaseId || prefillNewCase) setMode('cases');
  }, [selectedCaseId, prefillNewCase]);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminReviewQueue(token, {
        filter,
        q: query.trim() || undefined,
      });
      setItems(data);
      setSelectedReviewId((prev) =>
        prev && data.some((it) => it.reviewId === prev) ? prev : data[0]?.reviewId ?? null,
      );
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được hàng đợi review.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, filter, query]);

  useEffect(() => {
    if (mode !== 'queue') return;
    const t = window.setTimeout(() => void loadQueue(), 180);
    return () => window.clearTimeout(t);
  }, [mode, loadQueue]);

  const active = useMemo(
    () => items.find((it) => it.reviewId === selectedReviewId) ?? null,
    [items, selectedReviewId],
  );

  async function handleQuickAction(action: 'CLEAR_FLAG' | 'HIDE_REVIEW' | 'RESTORE_REVIEW') {
    if (!active) return;
    const chosenReason: ReasonCode =
      action === 'CLEAR_FLAG' || action === 'RESTORE_REVIEW'
        ? reasonCode === 'REVIEW_SPAM' || reasonCode === 'ABUSIVE_CONTENT'
          ? 'FALSE_POSITIVE'
          : reasonCode
        : reasonCode === 'FALSE_POSITIVE' || reasonCode === 'ISSUE_RESOLVED'
          ? 'REVIEW_SPAM'
          : reasonCode;

    setSubmitting(true);
    setNotice(null);
    try {
      await moderateAdminReviewQuick(token, active.reviewId, {
        action,
        reasonCode: chosenReason,
        expectedRevision: active.revision,
      });
      const label =
        action === 'HIDE_REVIEW'
          ? 'Đã ẩn đánh giá công khai & cập nhật độ tin cậy'
          : action === 'CLEAR_FLAG'
            ? 'Đã gỡ cờ cảnh báo (xác nhận đánh giá hợp lệ)'
            : 'Đã khôi phục hiển thị đánh giá & cập nhật độ tin cậy';
      setNotice({ type: 'ok', text: `${label} (đã lưu nhật ký).` });
      await loadQueue();
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu quyết định duyệt review.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="adm-subtabs" role="tablist">
          <button
            type="button"
            className={`adm-subtab ${mode === 'queue' ? 'is-active' : ''}`}
            onClick={() => setMode('queue')}
          >
            Hàng đợi Review AI 1-Click ({items.length})
          </button>
          <button
            type="button"
            className={`adm-subtab ${mode === 'cases' ? 'is-active' : ''}`}
            onClick={() => setMode('cases')}
          >
            Hồ sơ Kiểm duyệt chi tiết ({cases.length})
          </button>
        </div>
      </div>

      {mode === 'cases' ? (
        <AdminCasesTab
          token={token}
          cases={cases}
          selectedCaseId={selectedCaseId}
          prefillNewCase={prefillNewCase}
          onSelectCaseId={onSelectCaseId}
          onClearPrefill={onClearPrefill}
          onAfterMutation={async () => {
            await onMutated();
          }}
        />
      ) : (
        <>
          {notice && (
            <div className={`adm-alert ${notice.type === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {notice.type === 'ok' ? <CheckCircle size={18} weight="fill" /> : <WarningCircle size={18} weight="fill" />}
                <span>{notice.text}</span>
              </div>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setNotice(null)}>
                Đóng
              </button>
            </div>
          )}

          <div className="adm-card" style={{ gap: 12 }}>
            <div className="adm-toolbar">
              <div className="adm-toolbar-filters">
                <div style={{ position: 'relative', minWidth: 230, flex: '1 1 240px', maxWidth: 360 }}>
                  <MagnifyingGlass
                    size={15}
                    style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--adm-muted)' }}
                  />
                  <input
                    type="search"
                    className="adm-input"
                    style={{ width: '100%', paddingLeft: 34 }}
                    placeholder="Tìm nội dung review, tên sản phẩm, shop..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="adm-subtabs">
                  {[
                    { key: 'FLAGGED_PENDING' as const, label: 'Chờ duyệt cờ AI' },
                    { key: 'HIDDEN' as const, label: 'Đã ẩn' },
                    { key: 'CLEARED' as const, label: 'Đã gỡ cờ' },
                    { key: 'ALL' as const, label: 'Tất cả' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`adm-subtab ${filter === tab.key ? 'is-active' : ''}`}
                      onClick={() => setFilter(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => void loadQueue()} disabled={loading}>
                <ArrowClockwise size={14} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          <div className="adm-queue-grid">
            {/* Left Queue List */}
            <section className="adm-card" style={{ gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>Danh sách đánh giá ({items.length})</strong>
                <span style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>Xếp theo mức nghi vấn</span>
              </div>

              {loading && items.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--adm-muted)', fontSize: 13 }}>Đang tải hàng đợi kiểm duyệt...</p>
              ) : items.length === 0 ? (
                <div className="adm-empty-state">
                  <ShieldCheck size={28} weight="duotone" />
                  <strong>Hàng đợi hiện trống</strong>
                  <p>Không còn đánh giá nào ở bộ lọc này.</p>
                </div>
              ) : (
                <div className="adm-queue-list">
                  {items.map((item) => {
                    const selected = item.reviewId === selectedReviewId;
                    return (
                      <button
                        key={item.reviewId}
                        type="button"
                        className={`adm-queue-item ${selected ? 'is-selected' : ''}`}
                        onClick={() => setSelectedReviewId(item.reviewId)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            className={`adm-pill ${
                              item.priority === 'HIGH'
                                ? 'is-danger'
                                : item.priority === 'MEDIUM'
                                  ? 'is-warn'
                                  : 'is-ok'
                            }`}
                          >
                            {item.priority ? `Ưu tiên: ${item.priority}` : 'Bình thường'}
                            {item.suspicionScore !== null ? ` · ${Math.round(item.suspicionScore)}%` : ''}
                          </span>
                          <span className="adm-pill">
                            <Star size={11} weight="fill" color="#d97706" /> {item.rating}/5
                          </span>
                        </div>
                        <strong style={{ fontSize: 13, lineHeight: 1.35 }}>{item.productName}</strong>
                        <span style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>{item.shopName}</span>
                        <p
                          style={{
                            margin: 0,
                            fontSize: 12.2,
                            color: 'var(--adm-ink)',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          “{item.content || 'Không có nội dung văn bản.'}”
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right 3-Layer Evidence + 1-Click Moderation Panel */}
            <section className="adm-card" style={{ gap: 14 }}>
              {!active ? (
                <div className="adm-empty-state">
                  <FlagBanner size={30} weight="duotone" />
                  <strong>Chọn một đánh giá ở cột trái để xem 3 lớp bằng chứng</strong>
                  <p>Mọi thao tác ẩn, gỡ cờ hoặc khôi phục đều tự động tính lại độ tin cậy và ghi nhật ký quản trị.</p>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    {active.productImage && (
                      <img src={active.productImage} alt="" className="adm-thumb" style={{ width: 52, height: 52 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <strong style={{ fontSize: 15.5 }}>{active.productName}</strong>
                      <div style={{ fontSize: 12.5, color: 'var(--adm-muted)', marginTop: 2 }}>
                        Gian hàng: <strong>{active.shopName}</strong> · Revision #{active.revision}
                      </div>
                    </div>
                    <span className={`adm-pill ${active.isHiddenByAdmin ? 'is-danger' : 'is-ok'}`}>
                      {active.isHiddenByAdmin ? 'Đang ẩn công khai' : 'Đang hiển thị'}
                    </span>
                  </div>

                  {/* Layer 1 */}
                  <div className="adm-layer-card">
                    <div className="adm-layer-head">
                      <span className="adm-layer-num">1</span>
                      <span>Lớp 1 · Tín hiệu Nghi vấn &amp; Chỉ số Tin cậy AI</span>
                      {active.priority && (
                        <span className={`adm-pill ${active.priority === 'HIGH' ? 'is-danger' : 'is-warn'}`}>
                          Mức hàng đợi: {active.priority}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <span className={`adm-pill ${active.analysis.isSuspicious ? 'is-danger' : 'is-ok'}`}>
                        {active.analysis.isSuspicious ? 'AI gắn cờ nghi vấn' : 'AI không gắn cờ'}
                      </span>
                      {active.suspicionScore !== null && (
                        <span className="adm-pill is-warn">Điểm nghi vấn: {active.suspicionScore}%</span>
                      )}
                      <span className="adm-pill">
                        Trọng số tin cậy: {active.credibilityWeight !== null ? active.credibilityWeight.toFixed(2) : '—'}
                      </span>
                      {active.analysis.modelVersion && (
                        <span className="adm-pill">Model: {active.analysis.modelVersion}</span>
                      )}
                    </div>
                    {active.analysis.suspicionReasons.length > 0 && (
                      <div style={{ fontSize: 12.5 }}>
                        <strong>Dấu hiệu phát hiện:</strong> {active.analysis.suspicionReasons.join(', ')}
                      </div>
                    )}
                  </div>

                  {/* Layer 2 */}
                  <div className="adm-layer-card">
                    <div className="adm-layer-head">
                      <span className="adm-layer-num">2</span>
                      <span>Bước 2 · Xác thực đơn hàng &amp; Nội dung (Ẩn thông tin riêng tư)</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <span className="adm-pill is-ok">
                        <Lock size={12} weight="fill" />
                        <span>Đã ẩn danh tính người mua</span>
                      </span>
                      <span className={`adm-pill ${active.purchase.verification === 'VERIFIED' ? 'is-ok' : 'is-warn'}`}>
                        {active.purchase.verification === 'VERIFIED'
                          ? `Đơn mua thật (${active.purchase.orderStatus ?? 'COMPLETED'})`
                          : active.purchase.verification === 'IMPORTED'
                            ? 'Review Import'
                            : active.purchase.verification === 'SEEDED'
                              ? 'Dữ liệu mẫu'
                              : 'Chưa xác thực đơn'}
                      </span>
                      <span className="adm-pill">
                        <Star size={12} weight="fill" color="#d97706" /> {active.rating}/5
                      </span>
                    </div>
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 9,
                        background: 'var(--adm-canvas)',
                        border: '1px solid var(--adm-line)',
                        fontSize: 13.5,
                        lineHeight: 1.55,
                      }}
                    >
                      “{active.content || 'Không có nội dung văn bản.'}”
                    </div>
                  </div>

                  {/* Layer 3 */}
                  <div className="adm-layer-card">
                    <div className="adm-layer-head">
                      <span className="adm-layer-num">3</span>
                      <span>Bước 3 · Điểm nổi bật &amp; Cảm xúc đánh giá</span>
                    </div>
                    {active.analysis.aspects.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--adm-muted)' }}>
                        Chưa có thẻ nhận xét chi tiết cho đánh giá này.
                      </p>
                    ) : (
                      <div className="adm-aspect-chips">
                        {active.analysis.aspects.map((asp, idx) => (
                          <span key={`${asp.aspect}-${idx}`} className={`adm-aspect-chip is-${asp.sentiment}`}>
                            {SPRINT3_ASPECT_LABELS_VI[asp.aspect] ?? asp.aspect} · {asp.sentiment}
                            {typeof asp.confidence === 'number' ? ` (${Math.round(asp.confidence * 100)}%)` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 1-Click Action Bar */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      background: 'var(--adm-canvas)',
                      border: '1px solid var(--adm-line)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <label htmlFor="queue-reason" style={{ fontSize: 12, fontWeight: 700 }}>
                        Mã lý do lưu Nhật ký Kiểm toán (khóa theo Revision #{active.revision})
                      </label>
                      <select
                        id="queue-reason"
                        className="adm-select"
                        value={reasonCode}
                        onChange={(e) => setReasonCode(e.target.value as ReasonCode)}
                      >
                        {REASON_CODES.map((code) => (
                          <option key={code} value={code}>
                            {REASON_CODE_LABELS_VI[code]} ({code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!active.isHiddenByAdmin && active.analysis.isSuspicious && !active.flagCleared && (
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm"
                          disabled={submitting}
                          onClick={() => void handleQuickAction('CLEAR_FLAG')}
                        >
                          <CheckCircle size={15} />
                          <span>Gỡ cờ AI (Review hợp lệ)</span>
                        </button>
                      )}
                      {!active.isHiddenByAdmin ? (
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-plum"
                          disabled={submitting}
                          onClick={() => void handleQuickAction('HIDE_REVIEW')}
                        >
                          <EyeSlash size={15} />
                          <span>Ẩn đánh giá công khai</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-plum"
                          disabled={submitting}
                          onClick={() => void handleQuickAction('RESTORE_REVIEW')}
                        >
                          <Eye size={15} />
                          <span>Khôi phục hiển thị</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
