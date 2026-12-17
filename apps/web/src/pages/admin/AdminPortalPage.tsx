import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowClockwise,
  Bank,
  ChartBar,
  ClockCounterClockwise,
  FlagBanner,
  LockKey,
  Megaphone,
  Package,
  Receipt,
  ShieldCheck,
  ShieldWarning,
  ShoppingBag,
  SignOut,
  Storefront,
  Users,
} from '@phosphor-icons/react';
import {
  AdminApiError,
  AdminCaseDto,
  AdminOverviewDto,
  AdminPulseDto,
  AuditEventDto,
  detectNonAdminActiveSession,
  fetchAdminAuditEvents,
  fetchAdminCases,
  fetchAdminOverview,
  fetchAdminPulse,
  isAdminEndpointUnavailableError,
  loadAdminSession,
  loginAdminAccount,
  NonAdminSessionHint,
  saveAdminSession,
  TargetType,
} from '../../services/adminApi';
import { AuthSession } from '../../services/sellerApi';
import { ZendoLogo } from '../../components/ZendoLogo';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { AdminAuditTab } from './AdminAuditTab';
import { AdminCatalogTab } from './AdminCatalogTab';
import { AdminFinanceTab, AdminMarketingTab } from './AdminMarketingFinanceTab';
import { AdminOrdersTab, AdminUsersTab } from './AdminOrdersUsersTab';
import { AdminPulseTab } from './AdminPulseTab';
import { AdminReviewQueueTab } from './AdminReviewQueueTab';
import { AdminShopsTab } from './AdminShopsTab';
import '../../styles/admin.css';

type AdminTabKey =
  | 'overview'
  | 'shops'
  | 'catalog'
  | 'reviews'
  | 'orders'
  | 'users'
  | 'marketing'
  | 'finance'
  | 'audit';

const TAB_META: Record<AdminTabKey, { title: string; subtitle: string }> = {
  overview: {
    title: 'Tổng quan Điều hành Sàn',
    subtitle: 'Theo dõi doanh số toàn sàn, Top gian hàng, xu hướng 14 ngày và cảnh báo vận hành.',
  },
  shops: {
    title: 'Quản lý Gian hàng',
    subtitle: 'Gắn huy hiệu Shop Mall / Yêu thích, theo dõi điểm phạt và nhắc nhở / tạm khóa 1 chạm.',
  },
  catalog: {
    title: 'Sản phẩm toàn sàn & Danh mục',
    subtitle: 'Kiểm soát sản phẩm theo ngành, độ tin cậy, tạm gỡ vi phạm và quản lý danh mục con.',
  },
  reviews: {
    title: 'Trung tâm Kiểm duyệt Đánh giá & Hồ sơ Vi phạm',
    subtitle: 'Hàng đợi đánh giá cần kiểm tra kèm bằng chứng chi tiết (đã ẩn thông tin cá nhân người mua).',
  },
  orders: {
    title: 'Giám sát Đơn hàng & Vận chuyển toàn sàn',
    subtitle: 'Theo dõi luồng đơn hàng đa gian hàng, thanh toán COD / VNPay và tỷ lệ hoàn tất.',
  },
  users: {
    title: 'Quản lý Người dùng & An toàn Tài khoản',
    subtitle: 'Giám sát tài khoản Người mua / Chủ shop, bảo mật thông tin cá nhân và khóa/mở khóa tài khoản vi phạm.',
  },
  marketing: {
    title: 'Chiến dịch Toàn sàn & Kho Voucher Shop',
    subtitle: 'Điều khiển chiến dịch đa ảnh nổi bật ra Trang chủ MIXI và giám sát mã ưu đãi toàn sàn.',
  },
  finance: {
    title: 'Đối soát Doanh thu & Hoa hồng Sàn',
    subtitle: 'Tính toán tiền tạm giữ, biểu phí hoa hồng theo ngành và doanh thu ròng từng gian hàng từ đơn hàng thực tế.',
  },
  audit: {
    title: 'Nhật ký Hoạt động Hệ thống',
    subtitle: 'Lưu vết toàn bộ quyết định quản trị kèm trạng thái trước và sau xử lý.',
  },
};

export function AdminPortalPage() {
  const { caseId: routeCaseId } = useParams<{ caseId?: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<AuthSession | null>(() => loadAdminSession());
  const [nonAdminHint, setNonAdminHint] = useState<NonAdminSessionHint | null>(() =>
    detectNonAdminActiveSession(),
  );
  const [showAdminLoginOverHint, setShowAdminLoginOverHint] = useState(false);

  const [email, setEmail] = useState('admin@vku.udn.vn');
  const [password, setPassword] = useState('Password123!');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTabKey>(() =>
    routeCaseId ? 'reviews' : 'overview',
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(
    routeCaseId ?? null,
  );
  const [prefillNewCase, setPrefillNewCase] = useState<{
    targetType: TargetType;
    targetId: string;
  } | null>(null);

  const [overview, setOverview] = useState<AdminOverviewDto | null>(null);
  const [pulse, setPulse] = useState<AdminPulseDto | null>(null);
  const [cases, setCases] = useState<AdminCaseDto[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  useEffect(() => {
    if (routeCaseId) {
      setSelectedCaseId(routeCaseId);
      setActiveTab('reviews');
    }
  }, [routeCaseId]);

  const loadAdminWorkspace = useCallback(async (activeSession: AuthSession) => {
    setLoading(true);
    setPulseError(null);
    setGlobalError(null);

    const handleFailure = (err: unknown): string => {
      if (err instanceof AdminApiError) {
        if (err.status === 401) {
          saveAdminSession(null);
          setSession(null);
          setAuthError('Phiên Admin đã hết hạn hoặc không hợp lệ (401). Vui lòng đăng nhập lại.');
          return err.message;
        }
        if (err.status === 403) {
          setForbiddenMessage(
            err.message || 'Tài khoản hiện tại không có quyền Quản trị viên (403).',
          );
          return err.message;
        }
      }
      if (isAdminEndpointUnavailableError(err)) {
        return 'Backend Quản trị (/api/v1/admin/*) chưa sẵn sàng hoặc đang bảo trì.';
      }
      return err instanceof Error ? err.message : 'Lỗi kết nối máy chủ quản trị.';
    };

    const [overviewRes, pulseRes, casesRes, auditRes] = await Promise.allSettled([
      fetchAdminOverview(activeSession.accessToken),
      fetchAdminPulse(activeSession.accessToken),
      fetchAdminCases(activeSession.accessToken),
      fetchAdminAuditEvents(activeSession.accessToken),
    ]);

    if (overviewRes.status === 'fulfilled') {
      setOverview(overviewRes.value);
    } else {
      setOverview(null);
    }

    if (pulseRes.status === 'fulfilled') {
      setPulse(pulseRes.value);
    } else {
      setPulse(null);
      setPulseError(handleFailure(pulseRes.reason));
    }

    if (casesRes.status === 'fulfilled') {
      setCases(casesRes.value);
    } else {
      setCases([]);
      setGlobalError(handleFailure(casesRes.reason));
    }

    if (auditRes.status === 'fulfilled') {
      setAuditEvents(auditRes.value);
    } else {
      setAuditEvents([]);
      const msg = handleFailure(auditRes.reason);
      setGlobalError((prev) => prev || msg);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!session) return;
    void loadAdminWorkspace(session);
  }, [session, loadAdminWorkspace]);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setForbiddenMessage(null);
    try {
      const loggedIn = await loginAdminAccount(email, password);
      saveAdminSession(loggedIn);
      setSession(loggedIn);
      setShowAdminLoginOverHint(false);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 403) {
        setForbiddenMessage(err.message);
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Đăng nhập Admin thất bại.',
        );
      }
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    saveAdminSession(null);
    setSession(null);
    setOverview(null);
    setPulse(null);
    setCases([]);
    setAuditEvents([]);
    setForbiddenMessage(null);
    setNonAdminHint(detectNonAdminActiveSession());
    setShowAdminLoginOverHint(false);
    if (routeCaseId) navigate('/admin', { replace: true });
  }

  function handleSelectCaseAndNavigate(caseId: string | null) {
    setSelectedCaseId(caseId);
    setActiveTab('reviews');
    if (caseId) {
      navigate(`/admin/cases/${encodeURIComponent(caseId)}`);
    } else {
      navigate('/admin');
    }
  }

  function handleQuickOpenCase(targetType: TargetType, targetId: string) {
    const existingOpen = cases.find(
      (c) =>
        c.status === 'OPEN' &&
        c.targetType === targetType &&
        c.targetId === targetId,
    );
    if (existingOpen) {
      handleSelectCaseAndNavigate(existingOpen.id);
      return;
    }
    setPrefillNewCase({ targetType, targetId });
    setSelectedCaseId(null);
    setActiveTab('reviews');
    if (routeCaseId) navigate('/admin');
  }

  const pendingReviewsCount = overview?.kpis.pendingFlaggedReviews ?? 0;
  const openCasesCount = cases.filter((c) => c.status === 'OPEN').length;
  const restrictedShopsCount = overview?.kpis.restrictedShops ?? 0;
  const activeMeta = TAB_META[activeTab];

  // Unauthenticated / Non-Admin RBAC Gate
  if (!session) {
    const showForbiddenCard =
      Boolean(forbiddenMessage) ||
      (Boolean(nonAdminHint) && !showAdminLoginOverHint);

    return (
      <div className="adm-console" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="adm-auth-wrap" style={{ width: '100%' }}>
          {showForbiddenCard ? (
            <section className="adm-forbidden-card" role="alert">
              <div className="adm-forbidden-icon">
                <ShieldWarning size={32} weight="duotone" />
              </div>
              <span className="adm-pill is-danger">HTTP 403 · Từ chối truy cập</span>
              <h1 style={{ margin: 0, fontSize: 22 }}>
                Không có quyền truy cập Cổng Quản Trị Sàn
              </h1>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--adm-muted)', lineHeight: 1.6 }}>
                {forbiddenMessage ||
                  `Trình duyệt hiện đang đăng nhập phiên ${
                    nonAdminHint?.role === 'SELLER' ? 'Chủ Shop (SELLER)' : 'Người mua (BUYER)'
                  } (${nonAdminHint?.fullName}). Chỉ tài khoản có vai trò ADMIN mới được phép truy cập /admin và các API kiểm duyệt.`}
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                <Link to="/" className="adm-btn">
                  Quay về Sàn Người Mua
                </Link>
                {nonAdminHint?.role === 'SELLER' && (
                  <Link to="/seller" className="adm-btn">
                    Về Kênh Chủ Shop
                  </Link>
                )}
                <button
                  type="button"
                  className="adm-btn adm-btn-plum"
                  onClick={() => {
                    setForbiddenMessage(null);
                    setShowAdminLoginOverHint(true);
                  }}
                >
                  <LockKey size={15} weight="bold" />
                  <span>Đăng nhập bằng tài khoản Admin</span>
                </button>
              </div>
            </section>
          ) : (
            <section className="adm-auth-card">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <ZendoLogo size="lg" subtitle="Quản Trị Sàn" />
                <div>
                  <h1 style={{ margin: '6px 0 0', fontSize: 18 }}>
                    Đăng nhập Quản trị Sàn MIXI
                  </h1>
                  <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--adm-muted)' }}>
                    Xác thực quyền Quản trị viên để điều hành toàn sàn &amp; theo dõi nhật ký hoạt động.
                  </p>
                </div>
              </div>

              {authError && (
                <div className="adm-alert is-err" role="alert">
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleLoginSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <label htmlFor="admin-email-input" style={{ fontSize: 12.5, fontWeight: 700 }}>
                    Email Quản trị viên
                  </label>
                  <input
                    id="admin-email-input"
                    type="email"
                    className="adm-input"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@vku.udn.vn"
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <label htmlFor="admin-password-input" style={{ fontSize: 12.5, fontWeight: 700 }}>
                    Mật khẩu
                  </label>
                  <input
                    id="admin-password-input"
                    type="password"
                    className="adm-input"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="adm-btn adm-btn-plum"
                  disabled={authLoading}
                  style={{ width: '100%', padding: '10px 14px' }}
                >
                  <ShieldCheck size={16} weight="bold" />
                  <span>{authLoading ? 'Đang xác thực quyền ADMIN...' : 'Vào Cổng Quản Trị Sàn'}</span>
                </button>
              </form>

              <div style={{ fontSize: 12, color: 'var(--adm-muted)', borderTop: '1px solid var(--adm-line)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span>
                  Demo Admin: <code className="adm-code">admin@vku.udn.vn</code> / <code className="adm-code">Password123!</code>
                </span>
                <Link to="/" style={{ color: 'var(--adm-plum)', fontWeight: 700, textDecoration: 'none' }}>
                  Về Sàn Người Mua →
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="adm-console">
      {/* Left Executive Sidebar */}
      <aside className="adm-sidebar" aria-label="Điều hướng Quản trị Sàn">
        <div className="adm-sidebar-brand" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <ZendoLogo size="sm" subtitle="Admin" />
          <ThemeToggleButton compact />
        </div>

        <nav className="adm-sidebar-nav">
          <div className="adm-sidebar-group-label">Điều hành &amp; Kiểm duyệt</div>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('overview');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <ChartBar size={17} weight={activeTab === 'overview' ? 'fill' : 'regular'} />
              <span>Tổng quan &amp; Pulse</span>
            </span>
          </button>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'shops' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('shops');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <Storefront size={17} weight={activeTab === 'shops' ? 'fill' : 'regular'} />
              <span>Gian hàng</span>
            </span>
            {overview && (
              <span className={`adm-side-badge ${restrictedShopsCount > 0 ? 'is-alert' : ''}`}>
                {overview.kpis.totalShops}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'catalog' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('catalog');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <Package size={17} weight={activeTab === 'catalog' ? 'fill' : 'regular'} />
              <span>Sản phẩm &amp; Danh mục</span>
            </span>
            {overview && <span className="adm-side-badge">{overview.kpis.totalProducts}</span>}
          </button>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'reviews' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('reviews')}
          >
            <span className="adm-side-item-main">
              <FlagBanner size={17} weight={activeTab === 'reviews' ? 'fill' : 'regular'} />
              <span>Kiểm duyệt Review</span>
            </span>
            {(pendingReviewsCount > 0 || openCasesCount > 0) && (
              <span className="adm-side-badge is-alert">
                {pendingReviewsCount || openCasesCount}
              </span>
            )}
          </button>

          <div className="adm-sidebar-group-label">Giao dịch &amp; Tài khoản</div>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'orders' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('orders');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <Receipt size={17} weight={activeTab === 'orders' ? 'fill' : 'regular'} />
              <span>Đơn hàng toàn sàn</span>
            </span>
            {overview && <span className="adm-side-badge">{overview.kpis.totalOrders}</span>}
          </button>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'users' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('users');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <Users size={17} weight={activeTab === 'users' ? 'fill' : 'regular'} />
              <span>Người dùng</span>
            </span>
            {overview && (
              <span className="adm-side-badge">
                {overview.kpis.totalBuyers + overview.kpis.totalSellers}
              </span>
            )}
          </button>

          <div className="adm-sidebar-group-label">Tăng trưởng &amp; Tài chính</div>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'marketing' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('marketing');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <Megaphone size={17} weight={activeTab === 'marketing' ? 'fill' : 'regular'} />
              <span>Chiến dịch &amp; Voucher</span>
            </span>
            {overview?.campaignBannerEnabled && (
              <span className="adm-side-badge is-alert">LIVE</span>
            )}
          </button>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'finance' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('finance');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <Bank size={17} weight={activeTab === 'finance' ? 'fill' : 'regular'} />
              <span>Đối soát &amp; Hoa hồng</span>
            </span>
          </button>

          <button
            type="button"
            className={`adm-side-item ${activeTab === 'audit' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('audit');
              if (routeCaseId) navigate('/admin');
            }}
          >
            <span className="adm-side-item-main">
              <ClockCounterClockwise size={17} weight={activeTab === 'audit' ? 'fill' : 'regular'} />
              <span>Nhật ký Kiểm toán</span>
            </span>
            <span className="adm-side-badge">{auditEvents.length}</span>
          </button>
        </nav>

        <div className="adm-sidebar-footer">
          <Link to="/" className="adm-side-link">
            <ShoppingBag size={16} />
            <span>Sàn Người Mua (/)</span>
          </Link>
          <Link to="/seller" className="adm-side-link">
            <Storefront size={16} />
            <span>Kênh Chủ Shop (/seller)</span>
          </Link>
          <button
            type="button"
            className="adm-side-link"
            style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--adm-plum)' }}
            onClick={handleLogout}
          >
            <SignOut size={16} />
            <span>Đăng xuất ({session.user.fullName})</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="adm-workspace">
        <header className="adm-workspace-header">
          <div className="adm-workspace-title">
            <h1>{activeMeta.title}</h1>
            <p>{activeMeta.subtitle}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="adm-pill is-ok">
              <ShieldCheck size={14} weight="fill" />
              <span>{session.user.fullName} · ADMIN</span>
            </span>
            <button
              type="button"
              className="adm-btn adm-btn-sm"
              disabled={loading}
              onClick={() => void loadAdminWorkspace(session)}
            >
              <ArrowClockwise size={14} />
              <span>{loading ? 'Đang tải...' : 'Đồng bộ toàn sàn'}</span>
            </button>
          </div>
        </header>

        <main className="adm-workspace-body">
          {forbiddenMessage && (
            <div className="adm-alert is-err" role="alert">
              <span>{forbiddenMessage}</span>
            </div>
          )}

          {globalError && (
            <div className="adm-alert is-warn" role="alert">
              <span>{globalError}</span>
              <button
                type="button"
                className="adm-btn adm-btn-sm"
                onClick={() => void loadAdminWorkspace(session)}
              >
                Thử lại
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <AdminPulseTab
              overview={overview}
              pulse={pulse}
              cases={cases}
              loading={loading}
              pulseError={pulseError}
              onOpenCaseDetail={handleSelectCaseAndNavigate}
              onOpenQuickCase={handleQuickOpenCase}
              onOpenReviewQueue={() => setActiveTab('reviews')}
              onRefresh={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'shops' && (
            <AdminShopsTab
              token={session.accessToken}
              onMutated={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'catalog' && (
            <AdminCatalogTab
              token={session.accessToken}
              onMutated={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'reviews' && (
            <AdminReviewQueueTab
              token={session.accessToken}
              cases={cases}
              selectedCaseId={selectedCaseId}
              prefillNewCase={prefillNewCase}
              onSelectCaseId={handleSelectCaseAndNavigate}
              onClearPrefill={() => setPrefillNewCase(null)}
              onMutated={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrdersTab token={session.accessToken} />
          )}

          {activeTab === 'users' && (
            <AdminUsersTab
              token={session.accessToken}
              currentAdminId={session.user.id}
              onMutated={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'marketing' && (
            <AdminMarketingTab
              token={session.accessToken}
              onMutated={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'finance' && (
            <AdminFinanceTab
              token={session.accessToken}
              onMutated={() => void loadAdminWorkspace(session)}
            />
          )}

          {activeTab === 'audit' && (
            <AdminAuditTab
              events={auditEvents}
              loading={loading}
              onOpenCaseDetail={handleSelectCaseAndNavigate}
            />
          )}
        </main>
      </div>
    </div>
  );
}
