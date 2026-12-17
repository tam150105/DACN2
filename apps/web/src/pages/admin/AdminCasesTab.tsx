import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  CheckCircle,
  Lock,
  PlusCircle,
  ShieldCheck,
  Star,
  WarningCircle,
} from '@phosphor-icons/react';
import { SPRINT3_ASPECT_LABELS_VI } from '../../services/catalogApi';
import {
  ACTION_LABELS_VI,
  AdminApiError,
  AdminCaseDetailDto,
  AdminCaseDto,
  AuditEventDto,
  CASE_STATUS_LABELS_VI,
  CaseStatus,
  decideAdminCase,
  fetchAdminAuditEvents,
  fetchAdminCaseDetail,
  getAllowedActionsForCase,
  isReviewEvidence,
  isSaleTargetEvidence,
  ModerationAction,
  openAdminCase,
  REASON_CODE_LABELS_VI,
  REASON_CODES,
  ReasonCode,
  TARGET_TYPE_LABELS_VI,
  TARGET_TYPES,
  TargetType,
} from '../../services/adminApi';

interface AdminCasesTabProps {
  token: string;
  cases: AdminCaseDto[];
  selectedCaseId: string | null;
  prefillNewCase: { targetType: TargetType; targetId: string } | null;
  onSelectCaseId: (caseId: string | null) => void;
  onClearPrefill: () => void;
  onAfterMutation: () => Promise<void>;
}

const DEFAULT_REASON_BY_ACTION: Record<ModerationAction, ReasonCode> = {
  WARN: 'POLICY_VIOLATION',
  RESTRICT: 'POLICY_VIOLATION',
  RESTORE_SALE: 'ISSUE_RESOLVED',
  CLEAR_FLAG: 'FALSE_POSITIVE',
  HIDE_REVIEW: 'REVIEW_SPAM',
  RESTORE_REVIEW: 'FALSE_POSITIVE',
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatStateSummary(state: Record<string, unknown>): string {
  const keys = Object.keys(state);
  if (keys.length === 0) return '—';
  return keys
    .map((k) => {
      const val = state[k];
      if (val === null || val === undefined) return `${k}: null`;
      if (typeof val === 'object') return `${k}: ${JSON.stringify(val)}`;
      return `${k}: ${String(val)}`;
    })
    .join(' · ');
}

export function AdminCasesTab({
  token,
  cases,
  selectedCaseId,
  prefillNewCase,
  onSelectCaseId,
  onClearPrefill,
  onAfterMutation,
}: AdminCasesTabProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | CaseStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TargetType>('ALL');
  const [keyword, setKeyword] = useState('');

  // Quick open case form
  const [showOpenForm, setShowOpenForm] = useState(false);
  const [newTargetType, setNewTargetType] = useState<TargetType>('PRODUCT');
  const [newTargetId, setNewTargetId] = useState('');
  const [newReasonCode, setNewReasonCode] =
    useState<ReasonCode>('POLICY_VIOLATION');
  const [openingCase, setOpeningCase] = useState(false);

  // Selected case detail & audit history
  const [detail, setDetail] = useState<AdminCaseDetailDto | null>(null);
  const [caseAudit, setCaseAudit] = useState<AuditEventDto[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailReloadTick, setDetailReloadTick] = useState(0);

  // Decision controls (require explicit action + reasonCode; confirm only after HTTP 200)
  const [selectedAction, setSelectedAction] = useState<ModerationAction | ''>('');
  const [decisionReason, setDecisionReason] = useState<ReasonCode | ''>('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!prefillNewCase) return;
    setShowOpenForm(true);
    setNewTargetType(prefillNewCase.targetType);
    setNewTargetId(prefillNewCase.targetId);
    setNewReasonCode(
      prefillNewCase.targetType === 'REVIEW'
        ? 'REVIEW_SPAM'
        : 'QUALITY_ISSUE',
    );
    onClearPrefill();
  }, [prefillNewCase, onClearPrefill]);

  const filteredCases = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && c.targetType !== typeFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.targetId.toLowerCase().includes(q) ||
        c.shopId.toLowerCase().includes(q) ||
        c.reasonCode.toLowerCase().includes(q)
      );
    });
  }, [cases, statusFilter, typeFilter, keyword]);

  useEffect(() => {
    if (!selectedCaseId) {
      setDetail(null);
      setCaseAudit([]);
      setDetailError(null);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    setSelectedAction('');
    setDecisionReason('');

    void Promise.all([
      fetchAdminCaseDetail(token, selectedCaseId),
      fetchAdminAuditEvents(token, selectedCaseId).catch(() => [] as AuditEventDto[]),
    ])
      .then(([d, auditRows]) => {
        if (cancelled) return;
        setDetail(d);
        setCaseAudit(auditRows);
        const allowed = getAllowedActionsForCase(d);
        if (allowed.length > 0) {
          setSelectedAction(allowed[0]);
          setDecisionReason(DEFAULT_REASON_BY_ACTION[allowed[0]]);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setDetailError(
          err instanceof Error
            ? err.message
            : 'Không tải được chi tiết hồ sơ từ máy chủ.',
        );
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, selectedCaseId, detailReloadTick]);

  async function handleOpenNewCase(e: FormEvent) {
    e.preventDefault();
    const cleanId = newTargetId.trim();
    if (!cleanId) {
      setFeedback({ type: 'err', text: 'Vui lòng nhập ID đối tượng cần mở hồ sơ.' });
      return;
    }
    setOpeningCase(true);
    setFeedback(null);
    try {
      const created = await openAdminCase(token, {
        targetType: newTargetType,
        targetId: cleanId,
        reasonCode: newReasonCode,
      });
      await onAfterMutation();
      onSelectCaseId(created.id);
      setNewTargetId('');
      setShowOpenForm(false);
      setFeedback({
        type: 'ok',
        text: `Đã mở hồ sơ ${created.id} (${TARGET_TYPE_LABELS_VI[created.targetType]}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể mở hồ sơ mới (kiểm tra đối tượng hoặc hồ sơ đang mở).',
      });
    } finally {
      setOpeningCase(false);
    }
  }

  async function handleSubmitDecision(e: FormEvent) {
    e.preventDefault();
    if (!detail || !selectedAction || !decisionReason) {
      setFeedback({
        type: 'err',
        text: 'Vui lòng chọn đầy đủ hành động và mã lý do bắt buộc.',
      });
      return;
    }

    const reviewEv = isReviewEvidence(detail.targetType, detail.evidence)
      ? detail.evidence
      : null;
    const expectedRevision =
      detail.targetType === 'REVIEW'
        ? reviewEv?.revision ?? detail.reviewRevision ?? 1
        : undefined;

    setSubmittingDecision(true);
    setFeedback(null);
    try {
      const updated = await decideAdminCase(token, detail.id, {
        action: selectedAction,
        reasonCode: decisionReason,
        ...(typeof expectedRevision === 'number' ? { expectedRevision } : {}),
      });
      setDetailReloadTick((t) => t + 1);
      await onAfterMutation();
      setFeedback({
        type: 'ok',
        text: `Máy chủ đã lưu quyết định "${ACTION_LABELS_VI[updated.action ?? selectedAction]}" (${REASON_CODE_LABELS_VI[updated.reasonCode]}) vào nhật ký quản trị.`,
      });
    } catch (err) {
      const isConflict = err instanceof AdminApiError && err.status === 409;
      setFeedback({
        type: 'err',
        text: isConflict
          ? `${err.message} Vui lòng bấm "Tải lại bằng chứng" trước khi quyết định.`
          : err instanceof Error
            ? err.message
            : 'Không lưu được quyết định xử lý.',
      });
    } finally {
      setSubmittingDecision(false);
    }
  }

  const allowedActions = detail ? getAllowedActionsForCase(detail) : [];
  const reviewEvidence =
    detail && isReviewEvidence(detail.targetType, detail.evidence)
      ? detail.evidence
      : null;
  const saleEvidence =
    detail && isSaleTargetEvidence(detail.targetType, detail.evidence)
      ? detail.evidence
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {feedback && (
        <div
          className={`adm-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
          role="status"
        >
          <div>{feedback.text}</div>
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            onClick={() => setFeedback(null)}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Filter Toolbar + Quick Open Case */}
      <section className="adm-card">
        <div className="adm-card-head">
          <div className="adm-cases-toolbar">
            <select
              aria-label="Lọc trạng thái hồ sơ"
              className="adm-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CaseStatus)}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="OPEN">Chờ xử lý (OPEN)</option>
              <option value="RESOLVED">Đã xử lý (RESOLVED)</option>
            </select>

            <select
              aria-label="Lọc loại đối tượng"
              className="adm-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TargetType)}
            >
              <option value="ALL">Tất cả đối tượng</option>
              {TARGET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TARGET_TYPE_LABELS_VI[t]} ({t})
                </option>
              ))}
            </select>

            <input
              type="search"
              className="adm-input"
              placeholder="Tìm theo ID hồ sơ, đối tượng, shopId..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ minWidth: 240 }}
            />
          </div>

          <button
            type="button"
            className="adm-btn adm-btn-dark"
            onClick={() => setShowOpenForm((v) => !v)}
          >
            <PlusCircle size={16} weight="bold" />
            <span>{showOpenForm ? 'Đóng form mở hồ sơ' : 'Mở hồ sơ kiểm duyệt mới'}</span>
          </button>
        </div>

        {showOpenForm && (
          <form className="adm-open-form" onSubmit={(e) => void handleOpenNewCase(e)}>
            <select
              aria-label="Loại đối tượng mở hồ sơ"
              className="adm-select"
              value={newTargetType}
              onChange={(e) => setNewTargetType(e.target.value as TargetType)}
            >
              {TARGET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TARGET_TYPE_LABELS_VI[t]}
                </option>
              ))}
            </select>

            <input
              required
              className="adm-input"
              placeholder="Nhập UUID Shop / Sản phẩm / Review"
              value={newTargetId}
              onChange={(e) => setNewTargetId(e.target.value)}
            />

            <select
              aria-label="Mã lý do mở hồ sơ"
              className="adm-select"
              value={newReasonCode}
              onChange={(e) => setNewReasonCode(e.target.value as ReasonCode)}
            >
              {REASON_CODES.map((rc) => (
                <option key={rc} value={rc}>
                  {REASON_CODE_LABELS_VI[rc]}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={openingCase}
              className="adm-btn adm-btn-primary"
            >
              {openingCase ? 'Đang mở...' : 'Xác nhận mở hồ sơ'}
            </button>
          </form>
        )}
      </section>

      {/* Split View: Case List + Case Detail & Decisions */}
      <div className="adm-cases-split">
        <section className="adm-card">
          <div className="adm-card-head">
            <h3>Danh sách hồ sơ ({filteredCases.length})</h3>
          </div>

          {filteredCases.length === 0 ? (
            <div className="adm-empty-state">
              <strong>Không có hồ sơ nào khớp bộ lọc</strong>
              <p>Hãy thử đổi bộ lọc trạng thái/đối tượng hoặc mở hồ sơ mới.</p>
            </div>
          ) : (
            <div className="adm-case-list">
              {filteredCases.map((c) => {
                const active = c.id === selectedCaseId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`adm-case-row ${active ? 'is-active' : ''}`}
                    onClick={() => onSelectCaseId(c.id)}
                  >
                    <div className="adm-top3-top">
                      <span
                        className={`adm-pill ${
                          c.status === 'OPEN' ? 'is-warn' : 'is-ok'
                        }`}
                      >
                        {CASE_STATUS_LABELS_VI[c.status]}
                      </span>
                      <span className="adm-pill is-indigo">
                        {TARGET_TYPE_LABELS_VI[c.targetType]}
                      </span>
                      <span className="adm-pill">
                        {c.source === 'AI' ? 'AI gắn cờ' : 'Admin tạo'}
                      </span>
                    </div>
                    <strong style={{ fontSize: 13 }}>
                      {REASON_CODE_LABELS_VI[c.reasonCode] ?? c.reasonCode}
                    </strong>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      Đối tượng: <code className="adm-code">{c.targetId}</code>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-subtle)' }}>
                      {c.action
                        ? `Quyết định: ${ACTION_LABELS_VI[c.action]}`
                        : 'Chưa ra quyết định'}{' '}
                      · Cập nhật {formatDateTime(c.updatedAt)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail Panel */}
        <section className="adm-card">
          {!selectedCaseId ? (
            <div className="adm-empty-state">
              <ShieldCheck size={28} weight="duotone" />
              <strong>Chọn một hồ sơ để xem bằng chứng chi tiết trước khi xử lý</strong>
              <p>
                Hệ thống yêu cầu mở và đọc bằng chứng đầy đủ (và revision đối với
                đánh giá) trước khi thực hiện nhắc nhở, tạm gỡ hay khôi phục.
              </p>
            </div>
          ) : detailLoading ? (
            <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
              Đang tải bằng chứng hồ sơ <code className="adm-code">{selectedCaseId}</code>...
            </p>
          ) : detailError || !detail ? (
            <div className="adm-alert is-err" role="alert">
              <div>
                <strong>Không tải được chi tiết hồ sơ</strong>
                <p style={{ margin: '4px 0 0' }}>{detailError || 'Thiếu dữ liệu.'}</p>
              </div>
              <button
                type="button"
                className="adm-btn adm-btn-sm"
                onClick={() => setDetailReloadTick((t) => t + 1)}
              >
                Tải lại
              </button>
            </div>
          ) : (
            <>
              <div className="adm-detail-header">
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                    <span
                      className={`adm-pill ${
                        detail.status === 'OPEN' ? 'is-warn' : 'is-ok'
                      }`}
                    >
                      {CASE_STATUS_LABELS_VI[detail.status]}
                    </span>
                    <span className="adm-pill is-indigo">
                      {TARGET_TYPE_LABELS_VI[detail.targetType]}
                    </span>
                    {detail.action && (
                      <span className="adm-pill is-danger">
                        Lệnh gần nhất: {ACTION_LABELS_VI[detail.action]}
                      </span>
                    )}
                  </div>
                  <h2 style={{ margin: 0, fontSize: 17 }}>
                    Hồ sơ <code className="adm-code">{detail.id}</code>
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--ink-muted)' }}>
                    Lý do: <strong>{REASON_CODE_LABELS_VI[detail.reasonCode]}</strong> ·
                    Shop: <code className="adm-code">{detail.shopId}</code> · Tạo lúc{' '}
                    {formatDateTime(detail.createdAt)}
                  </p>
                </div>

                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  onClick={() => setDetailReloadTick((t) => t + 1)}
                >
                  <ArrowClockwise size={14} weight="bold" />
                  <span>Tải lại bằng chứng</span>
                </button>
              </div>

              {/* Evidence Section */}
              {detail.targetType === 'REVIEW' ? (
                reviewEvidence ? (
                  <div className="adm-evidence-layers">
                    {/* Layer 1: AI Signals & Tier */}
                    <div className="adm-layer-card">
                      <div className="adm-layer-head">
                        <span className="adm-layer-num">1</span>
                        <span>Lớp 1 · Lý do nghi vấn &amp; Chỉ số tin cậy AI</span>
                        {reviewEvidence.queueTier && (
                          <span
                            className={`adm-pill ${
                              reviewEvidence.queueTier === 'HIGH'
                                ? 'is-danger'
                                : reviewEvidence.queueTier === 'LOW'
                                  ? 'is-ok'
                                  : 'is-warn'
                            }`}
                          >
                            Mức hàng đợi: {reviewEvidence.queueTier}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
                        <span
                          className={`adm-pill ${
                            reviewEvidence.aiSummary?.isSuspicious === true
                              ? 'is-danger'
                              : reviewEvidence.aiSummary?.isSuspicious === false
                                ? 'is-ok'
                                : 'is-warn'
                          }`}
                        >
                          {reviewEvidence.aiSummary?.isSuspicious === true
                            ? 'AI gắn cờ nghi vấn'
                            : reviewEvidence.aiSummary?.isSuspicious === false
                              ? 'AI không gắn cờ'
                              : 'Chưa có kết luận AI'}
                        </span>
                        {typeof reviewEvidence.suspicionScore === 'number' && (
                          <span className="adm-pill is-warn">
                            Điểm nghi vấn: {reviewEvidence.suspicionScore}%
                          </span>
                        )}
                        <span className="adm-pill">
                          Trạng thái phân tích:{' '}
                          {reviewEvidence.aiSummary?.status ?? 'Chưa có dữ liệu'}
                        </span>
                        <span className="adm-pill">
                          Trọng số tin cậy:{' '}
                          {typeof reviewEvidence.aiSummary?.credibilityWeight ===
                          'number'
                            ? reviewEvidence.aiSummary.credibilityWeight.toFixed(2)
                            : 'Thiếu dữ liệu'}
                        </span>
                        {(reviewEvidence.modelVersion ||
                          reviewEvidence.aiSummary?.modelVersion) && (
                          <span className="adm-pill">
                            Model:{' '}
                            {reviewEvidence.modelVersion ||
                              reviewEvidence.aiSummary?.modelVersion}
                          </span>
                        )}
                      </div>
                      {(reviewEvidence.aiSummary?.suspicionReasons?.length ?? 0) >
                      0 ? (
                        <div style={{ fontSize: 12.5 }}>
                          <strong>Dấu hiệu AI phát hiện:</strong>{' '}
                          {reviewEvidence.aiSummary?.suspicionReasons?.join(', ')}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Không có chuỗi lý do nghi vấn bổ sung từ AI.
                        </div>
                      )}
                      {reviewEvidence.trustSignals && (
                        <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                          spamProb:{' '}
                          {typeof reviewEvidence.trustSignals.spamProb === 'number'
                            ? `${Math.round(reviewEvidence.trustSignals.spamProb * 100)}%`
                            : '—'}{' '}
                          · Tương đồng ngữ nghĩa:{' '}
                          {typeof reviewEvidence.trustSignals.maxSimilarity ===
                          'number'
                            ? `${Math.round(reviewEvidence.trustSignals.maxSimilarity * 100)}%`
                            : '—'}{' '}
                          · Lệch cảm xúc/sao:{' '}
                          {reviewEvidence.trustSignals.sentimentRatingMismatch
                            ? 'Có'
                            : 'Không'}
                        </div>
                      )}
                      <small style={{ color: 'var(--ink-muted)' }}>
                        Lưu ý nghiệp vụ: Chỉ review bị gắn cờ chưa chắc là spam;
                        không kết luận spam từ cảm xúc tiêu cực thuần túy.
                      </small>
                    </div>

                    {/* Layer 2: Verified Purchase Context & Sanitized Content */}
                    <div className="adm-layer-card">
                      <div className="adm-layer-head">
                        <span className="adm-layer-num">2</span>
                        <span>
                          Lớp 2 · Ngữ cảnh đơn xác thực &amp; Nội dung (Ẩn định danh
                          Buyer)
                        </span>
                        <span className="adm-pill is-indigo">
                          Revision #{reviewEvidence.revision}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12.5 }}>
                        <span className="adm-pill is-ok">
                          <Lock size={12} weight="fill" />
                          <span>Người mua được bảo mật danh tính</span>
                        </span>
                        <span className="adm-pill">
                          Số sao:{' '}
                          <Star size={12} weight="fill" color="#d97706" />{' '}
                          {reviewEvidence.rating}/5
                        </span>
                        <span
                          className={`adm-pill ${
                            reviewEvidence.isHiddenByAdmin ? 'is-danger' : 'is-ok'
                          }`}
                        >
                          {reviewEvidence.isHiddenByAdmin
                            ? 'Đang bị Admin ẩn công khai'
                            : 'Đang hiển thị công khai'}
                        </span>
                        {reviewEvidence.purchase ? (
                          <span
                            className={`adm-pill ${
                              reviewEvidence.purchase.verification === 'VERIFIED'
                                ? 'is-ok'
                                : 'is-warn'
                            }`}
                          >
                            Xác thực đơn:{' '}
                            {reviewEvidence.purchase.verification === 'VERIFIED'
                              ? `Đã mua thật${reviewEvidence.purchase.orderStatus ? ` (${reviewEvidence.purchase.orderStatus})` : ''}`
                              : reviewEvidence.purchase.verification === 'IMPORTED'
                                ? 'Review Import'
                                : reviewEvidence.purchase.verification === 'SEEDED'
                                  ? 'Dữ liệu mẫu'
                                  : 'Chưa xác thực đơn'}
                          </span>
                        ) : reviewEvidence.source ? (
                          <span className="adm-pill">
                            Nguồn đơn: {reviewEvidence.source}
                          </span>
                        ) : null}
                      </div>
                      <div
                        style={{
                          padding: '10px 12px',
                          background: 'var(--surface)',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border)',
                          fontSize: 13,
                        }}
                      >
                        “{reviewEvidence.content || 'Không có nội dung văn bản.'}”
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        Sản phẩm:{' '}
                        <code className="adm-code">{reviewEvidence.productId}</code>
                        {reviewEvidence.moderation?.action &&
                          ` · Quyết định trước: ${ACTION_LABELS_VI[reviewEvidence.moderation.action]} (rev ${reviewEvidence.moderation.revision ?? '—'})`}
                      </div>
                    </div>

                    {/* Layer 3: Aspect Breakdown */}
                    <div className="adm-layer-card">
                      <div className="adm-layer-head">
                        <span className="adm-layer-num">3</span>
                        <span>Lớp 3 · Khía cạnh &amp; Cảm xúc đánh giá</span>
                      </div>
                      {(reviewEvidence.aiSummary?.aspects?.length ?? 0) === 0 ? (
                        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Chưa có thẻ khía cạnh (phân tích đang chờ hoặc không phát hiện khía
                          cạnh nổi bật).
                        </p>
                      ) : (
                        <div className="adm-aspect-chips">
                          {reviewEvidence.aiSummary?.aspects?.map((asp, i) => (
                            <span
                              key={`${asp.aspect}-${i}`}
                              className={`adm-aspect-chip is-${asp.sentiment}`}
                            >
                              {SPRINT3_ASPECT_LABELS_VI[asp.aspect] ?? asp.aspect} ·{' '}
                              {asp.sentiment}
                              {typeof asp.confidence === 'number'
                                ? ` (${Math.round(asp.confidence * 100)}%)`
                                : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="adm-alert is-warn">
                    Không tìm thấy bản ghi đánh giá gốc (có thể đã bị xóa khỏi dữ liệu).
                  </div>
                )
              ) : saleEvidence ? (
                <div className="adm-layer-card">
                  <div className="adm-layer-head">
                    <span className="adm-layer-num">1</span>
                    <span>
                      Thông tin {TARGET_TYPE_LABELS_VI[detail.targetType]} &amp; Tách
                      trạng thái bán
                    </span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>
                    {saleEvidence.name}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <span
                      className={`adm-pill ${
                        saleEvidence.adminRestricted ? 'is-danger' : 'is-ok'
                      }`}
                    >
                      Lệnh Admin:{' '}
                      {saleEvidence.adminRestricted
                        ? 'ĐANG TẠM GỠ / HẠN CHẾ'
                        : 'Không hạn chế'}
                    </span>
                    <span className="adm-pill">
                      Trạng thái do Seller tự đặt: {saleEvidence.sellerStatus}
                    </span>
                  </div>
                  <small style={{ color: 'var(--ink-muted)' }}>
                    Lưu ý: Chủ shop không thể tự gỡ lệnh hạn chế của Quản trị viên; khi được mở
                    bán lại, các sản phẩm shop đã tự ẩn vẫn giữ nguyên trạng thái ẩn.
                  </small>
                </div>
              ) : (
                <div className="adm-alert is-warn">
                  Không tìm thấy thông tin đối tượng gốc.
                </div>
              )}

              {/* Before -> After State History for this Case */}
              <div className="adm-diff-box">
                <strong style={{ fontSize: 13 }}>
                  Lịch sử trạng thái cũ / mới của hồ sơ ({caseAudit.length} sự kiện)
                </strong>
                {caseAudit.length === 0 ? (
                  <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                    Chưa có nhật ký chi tiết cho hồ sơ này.
                  </span>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {caseAudit.map((ev) => (
                      <div
                        key={ev.id}
                        style={{
                          padding: '8px 10px',
                          background: 'var(--surface-muted)',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <strong>
                            {ACTION_LABELS_VI[ev.action] ?? ev.action} ·{' '}
                            {REASON_CODE_LABELS_VI[ev.reasonCode]}
                          </strong>
                          <span style={{ color: 'var(--ink-muted)' }}>
                            {formatDateTime(ev.occurredAt)}
                          </span>
                        </div>
                        <div style={{ marginTop: 4, color: 'var(--ink-soft)' }}>
                          <span>Trước: {formatStateSummary(ev.before)}</span>
                          <br />
                          <span>Sau: {formatStateSummary(ev.after)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Decision Controls */}
              <form
                className="adm-decision-box"
                onSubmit={(e) => void handleSubmitDecision(e)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14 }}>
                    Quyết định kiểm duyệt (Lưu vào Nhật ký hoạt động)
                  </strong>
                  {detail.targetType === 'REVIEW' && reviewEvidence && (
                    <span className="adm-pill">
                      Khóa theo revision #{reviewEvidence.revision}
                    </span>
                  )}
                </div>

                {allowedActions.length === 0 ? (
                  <div className="adm-alert is-info">
                    Hồ sơ này đã ở trạng thái kết thúc ({ACTION_LABELS_VI[detail.action ?? 'OPEN_CASE']}).
                    Nếu phát sinh vi phạm mới cho đối tượng này, hãy mở hồ sơ mới.
                  </div>
                ) : (
                  <>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                        1. Chọn hành động xử lý / khôi phục:
                      </div>
                      <div className="adm-decision-actions">
                        {allowedActions.map((act) => {
                          const isSelected = selectedAction === act;
                          const isDanger = act === 'RESTRICT' || act === 'HIDE_REVIEW';
                          return (
                            <button
                              key={act}
                              type="button"
                              className={`adm-btn adm-btn-sm ${
                                isSelected
                                  ? isDanger
                                    ? 'adm-btn-danger'
                                    : 'adm-btn-dark'
                                  : ''
                              }`}
                              onClick={() => {
                                setSelectedAction(act);
                                setDecisionReason(DEFAULT_REASON_BY_ACTION[act]);
                              }}
                            >
                              {isSelected && <CheckCircle size={14} weight="fill" />}
                              <span>{ACTION_LABELS_VI[act]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label
                        htmlFor="adm-decision-reason"
                        style={{ fontSize: 12.5, fontWeight: 700 }}
                      >
                        2. Lý do xử lý bắt buộc:
                      </label>
                      <select
                        id="adm-decision-reason"
                        required
                        className="adm-select"
                        value={decisionReason}
                        onChange={(e) =>
                          setDecisionReason(e.target.value as ReasonCode | '')
                        }
                      >
                        <option value="">-- Chọn mã lý do bắt buộc --</option>
                        {REASON_CODES.map((rc) => (
                          <option key={rc} value={rc}>
                            {REASON_CODE_LABELS_VI[rc]} ({rc})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <small style={{ color: 'var(--ink-muted)' }}>
                        Chỉ xác nhận thành công sau khi máy chủ ghi cả quyết định và
                        nhật ký (HTTP 200).
                      </small>
                      <button
                        type="submit"
                        disabled={
                          submittingDecision || !selectedAction || !decisionReason
                        }
                        className="adm-btn adm-btn-primary"
                      >
                        {submittingDecision
                          ? 'Đang lưu quyết định...'
                          : 'Lưu quyết định kiểm duyệt'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
