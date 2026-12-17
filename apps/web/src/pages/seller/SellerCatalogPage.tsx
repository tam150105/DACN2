import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ZendoLogo } from '../../components/ZendoLogo';
import {
  ArrowClockwise,
  ArrowSquareOut,
  Bell,
  CaretLeft,
  CaretRight,
  ChatCenteredDots,
  ChartPieSlice,
  CheckCircle,
  Coin,
  Fire,
  GearSix,
  List,
  Package,
  PaintBrushBroad,
  PlusCircle,
  ShieldCheck,
  SignOut,
  Sparkle,
  Storefront,
  Ticket,
  TrendUp,
  Truck,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { buildShopPath } from '../../services/catalogApi';
import {
  ActionProposalDto,
  ActionProposalsListResponseDto,
  AuthSession,
  fetchMyProducts,
  fetchMyShop,
  fetchSellerActionProposals,
  fetchSellerDashboardOverview,
  fetchSellerModerationNotifications,
  fetchSellerReviews,
  isSellerModerationUnread,
  loadSavedSession,
  loadSellerModerationReadMap,
  loginAccount,
  markAllSellerModerationRead,
  markSellerModerationRead,
  registerSellerAccount,
  saveSession,
  SellerDashboardOverviewDto,
  SellerModerationNotificationDto,
  SellerProductDto,
  SellerReviewItemDto,
  SellerShopDto,
} from '../../services/sellerApi';
import {
  ACTION_LABELS_VI,
  CASE_STATUS_LABELS_VI,
  REASON_CODE_LABELS_VI,
  TARGET_TYPE_LABELS_VI,
} from '../../services/adminApi';
import { formatVnd } from '../../services/catalogApi';
import { fetchSellerOrders, OrderStatus, SellerOrderDto } from '../../services/sellerOrderApi';
import { OptimizerArea, SellerAiOptimizerTab } from './SellerAiOptimizerTab';
import { SellerDecorationTab } from './SellerDecorationTab';
import { SellerFinanceTab } from './SellerFinanceTab';
import { SellerMarketingTab } from './SellerMarketingTab';
import { SellerPlatformCampaignsTab } from './SellerPlatformCampaignsTab';
import { FilterStatus, SellerOrdersTab } from './SellerOrdersTab';
import { SellerOverviewTab } from './SellerOverviewTab';
import { SellerProductsTab } from './SellerProductsTab';
import { SellerReviewsTab } from './SellerReviewsTab';
import { SellerSettingsTab } from './SellerSettingsTab';
import {
  ProductQuickFilter,
  SELLER_DEMO_ACCOUNTS,
  SellerNavSection,
} from './SellerTypes';
import {
  SellerAiAssistantDrawer,
  SnapPrefillPayload,
} from '../../components/seller/SellerAiAssistantDrawer';
import { SellerIntelligenceCanvas } from '../../components/seller/SellerIntelligenceCanvas';
import {
  ActionProposalDto as AiPlaybookDraft,
  CompetitiveRadarResponseDto,
  SellerAiInventoryResponseDto,
  SellerCanvasTab,
  SellerListingDoctorResponseDto,
} from '../../services/sellerSidekickApi';
import '../../styles/seller.css';
import '../../styles/astryx-tokens.css';

interface SidebarGroupDef {
  id: string;
  label: string;
  items: Array<{
    key: SellerNavSection;
    label: string;
    icon: ReactNode;
    sprint5Soon?: boolean;
  }>;
}

const SIDEBAR_GROUPS: SidebarGroupDef[] = [
  {
    id: 'grp-overview',
    label: 'Tổng quan',
    items: [
      {
        key: 'overview',
        label: 'Trang Tổng quan',
        icon: <ChartPieSlice size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-ai',
    label: 'Trung Tâm AI',
    items: [
      {
        key: 'ai_playbook',
        label: 'Tạo chiến dịch',
        icon: <Sparkle size={17} weight="duotone" />,
      },
      {
        key: 'ai_inventory',
        label: 'Nhập hàng & Tồn kho',
        icon: <TrendUp size={17} weight="duotone" />,
      },
      {
        key: 'ai_doctor',
        label: 'Tối ưu bài & Đánh giá',
        icon: <ShieldCheck size={17} weight="duotone" />,
      },
      {
        key: 'ai_radar',
        label: 'So sánh ngành',
        icon: <ChartPieSlice size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-orders',
    label: 'Quản Lý Đơn Hàng',
    items: [
      {
        key: 'orders',
        label: 'Tất cả đơn hàng',
        icon: <Package size={17} weight="duotone" />,
      },
      {
        key: 'shipping_settings',
        label: 'Cài đặt vận chuyển',
        icon: <Truck size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-products',
    label: 'Quản Lý Sản Phẩm',
    items: [
      {
        key: 'products',
        label: 'Tất cả sản phẩm',
        icon: <Package size={17} weight="fill" />,
      },
      {
        key: 'product_new',
        label: 'Thêm sản phẩm mới',
        icon: <PlusCircle size={17} weight="duotone" />,
      },
      {
        key: 'ai_optimizer',
        label: 'Công cụ tối ưu AI',
        icon: <Sparkle size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-marketing',
    label: 'Kênh Marketing',
    items: [
      {
        key: 'marketing',
        label: 'Mã giảm giá của Shop',
        icon: <Ticket size={17} weight="duotone" />,
      },
      {
        key: 'platform_campaigns',
        label: 'Chiến dịch của Sàn',
        icon: <Fire size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-cskh',
    label: 'Chăm Sóc Khách Hàng',
    items: [
      {
        key: 'reviews',
        label: 'Quản lý Đánh giá',
        icon: <ChatCenteredDots size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-finance',
    label: 'Tài Chính',
    items: [
      {
        key: 'finance',
        label: 'Doanh Thu',
        icon: <Coin size={17} weight="duotone" />,
      },
    ],
  },
  {
    id: 'grp-shop',
    label: 'Quản Lý Shop',
    items: [
      {
        key: 'decoration',
        label: 'Trang Trí Shop',
        icon: <PaintBrushBroad size={17} weight="duotone" />,
      },
      {
        key: 'settings',
        label: 'Hồ Sơ & Địa chỉ kho',
        icon: <GearSix size={17} weight="duotone" />,
      },
    ],
  },
];

const SECTION_TITLES: Record<SellerNavSection, { title: string; sub: string }> = {
  overview: {
    title: 'Tổng quan Kênh Người Bán',
    sub: 'Danh sách việc cần làm hôm nay, phân tích bán hàng & sức khỏe gian hàng',
  },
  orders: {
    title: 'Quản lý Đơn hàng',
    sub: 'Theo dõi trạng thái đơn, xác nhận hàng loạt & in phiếu giao hàng',
  },
  shipping_settings: {
    title: 'Cài đặt Vận chuyển & Kho hàng',
    sub: 'Bật tắt kênh Tiêu chuẩn / Hỏa tốc 2H và định vị địa chỉ kho lấy hàng',
  },
  products: {
    title: 'Quản lý Sản phẩm & Tồn kho',
    sub: 'Chỉnh sửa nhanh giá, tồn kho và đồng bộ sản phẩm trên Zendo',
  },
  product_new: {
    title: 'Đăng Sản Phẩm Mới',
    sub: 'Tải ảnh sản phẩm, thiết lập phân loại và mô tả chi tiết cho gian hàng',
  },
  ai_playbook: {
    title: 'Tạo chiến dịch bán hàng',
    sub: 'Chọn dịp khuyến mãi, tùy chỉnh sản phẩm, mã giảm giá, tối ưu nội dung và gắn lên trang Shop',
  },
  ai_inventory: {
    title: 'Nhập hàng & Tồn kho thông minh',
    sub: 'Quản lý tồn kho Màu × Size, AI BamiBERT phân tích mẫu/màu khen-chê, lập phiếu nhập xưởng và cảnh báo vốn đọng xả tồn',
  },
  ai_inventory_dashboard: {
    title: 'Bảng theo dõi tồn kho',
    sub: 'Xem các sản phẩm cần nhập gấp, cận hạn và thử kịch bản tồn kho.',
  },
  ai_optimizer: {
    title: 'Trợ lý tối ưu gian hàng',
    sub: 'So sánh với ngành hàng, rà bài đăng và quản lý đề xuất đã lưu.',
  },
  ai_doctor: {
    title: 'Tối ưu bài đăng & Trả lời đánh giá',
    sub: 'Chấm điểm chất lượng sản phẩm, sửa nhanh 1 chạm và ưu tiên xử lý đánh giá cần phản hồi gấp',
  },
  ai_radar: {
    title: 'So sánh với đối thủ cùng ngành',
    sub: 'Đối chiếu 8 tiêu chí vận hành của gian hàng bạn với mặt bằng chung ngành (ẩn danh hoàn toàn)',
  },
  marketing: {
    title: 'Kênh Marketing — Mã Giảm Giá Shop',
    sub: 'Tạo thẻ Voucher hiển thị trên trang Shop và đồng bộ ưu đãi cho khách hàng',
  },
  platform_campaigns: {
    title: 'Chiến dịch của Sàn Zendo',
    sub: 'Đăng ký sản phẩm vào Flash Sale 3 khung giờ & Mega Sale toàn sàn',
  },
  reviews: {
    title: 'Trung tâm Chăm sóc & Đánh giá',
    sub: 'Theo dõi đánh giá xác thực từ người mua & soạn nhanh phản hồi',
  },
  finance: {
    title: 'Tài chính & Doanh thu Shop',
    sub: 'Tổng hợp doanh số đã ghi nhận, chờ ghi nhận và cơ cấu COD vs VNPay',
  },
  decoration: {
    title: 'Trình Trang Trí Gian Hàng',
    sub: 'Kéo thả trực tiếp hoặc chỉnh bố cục, xem trước rồi xuất bản',
  },
  settings: {
    title: 'Hồ sơ Gian hàng & Địa chỉ Kho',
    sub: 'Cập nhật nhận diện thương hiệu, hotline, chính sách và địa chỉ kho lấy hàng',
  },
};

export function SellerCatalogPage() {
  const [session, setSession] = useState<AuthSession | null>(() => loadSavedSession());
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('seller.coolmate@vku.udn.vn');
  const [password, setPassword] = useState('Password123!');
  const [fullName, setFullName] = useState('');
  const [registerShopName, setRegisterShopName] = useState('');

  const [shop, setShop] = useState<SellerShopDto | null>(null);
  const [products, setProducts] = useState<SellerProductDto[]>([]);
  const [orders, setOrders] = useState<SellerOrderDto[]>([]);
  const [reviews, setReviews] = useState<SellerReviewItemDto[]>([]);
  const [overview, setOverview] = useState<SellerDashboardOverviewDto | null>(null);
  const [proposalsData, setProposalsData] = useState<ActionProposalsListResponseDto | null>(
    null,
  );
  const [moderationNotices, setModerationNotices] = useState<
    SellerModerationNotificationDto[]
  >([]);
  const [moderationReadMap, setModerationReadMap] = useState<Record<string, string>>({});
  const [activeModerationNotice, setActiveModerationNotice] =
    useState<SellerModerationNotificationDto | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState<7 | 30>(7);
  const [optimizerArea, setOptimizerArea] = useState<OptimizerArea>('KHU_A');
  const [alertBellOpen, setAlertBellOpen] = useState(false);

  const [activeSection, setActiveSection] = useState<SellerNavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [ordersInitialStatus, setOrdersInitialStatus] = useState<FilterStatus>('ALL');
  const [productsInitialFilter, setProductsInitialFilter] =
    useState<ProductQuickFilter>('ALL');
  const [productsNewSignal, setProductsNewSignal] = useState(0);
  const [productsListSignal, setProductsListSignal] = useState(0);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [reviewsInitialStatus, setReviewsInitialStatus] = useState<
    'all' | 'unreplied' | 'replied'
  >('all');

  const [pendingOrderCount, setPendingOrderCount] = useState(0);
  const [unrepliedReviewCount, setUnrepliedReviewCount] = useState(0);
  const [sidekickOpen, setSidekickOpen] = useState(false);
  const [techMode, setTechMode] = useState(false);
  const [inventorySnapshot, setInventorySnapshot] =
    useState<SellerAiInventoryResponseDto | null>(null);
  const [playbookProposal, setPlaybookProposal] = useState<AiPlaybookDraft | null>(null);
  const [listingDoctorSnapshot, setListingDoctorSnapshot] =
    useState<SellerListingDoctorResponseDto | null>(null);
  const [radarSnapshot, setRadarSnapshot] = useState<CompetitiveRadarResponseDto | null>(null);
  const [aiSnapPrefill, setAiSnapPrefill] = useState<SnapPrefillPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const loadWorkspace = useCallback(
    async (activeSession: AuthSession, days: 7 | 30 = analyticsDays) => {
      setLoading(true);
      setBanner(null);
      try {
        const [myShop, myProducts, myOrders, modNotices] = await Promise.all([
          fetchMyShop(activeSession.accessToken),
          fetchMyProducts(activeSession.accessToken).catch(() => []),
          fetchSellerOrders(activeSession.accessToken, 'ALL').catch(() => []),
          fetchSellerModerationNotifications(activeSession.accessToken).catch(() => []),
        ]);

        setShop(myShop);
        setProducts(myProducts);
        setOrders(myOrders);
        setModerationNotices(modNotices);
        setModerationReadMap(loadSellerModerationReadMap(myShop?.id));
        setActiveModerationNotice(null);
        setPendingOrderCount(
          myOrders.filter((o) => o.orderStatus === 'PENDING_CONFIRM').length,
        );

        const revRes = await fetchSellerReviews(
          activeSession.accessToken,
          { replyStatus: 'all' },
          myProducts,
        ).catch(() => ({
          total: 0,
          unrepliedCount: 0,
          suspiciousCount: 0,
          items: [] as SellerReviewItemDto[],
        }));
        setReviews(revRes.items);

        const [ov, ap] = await Promise.all([
          fetchSellerDashboardOverview(activeSession.accessToken, days, {
            shop: myShop,
            products: myProducts,
            orders: myOrders,
            unrepliedReviewsCount: revRes.unrepliedCount,
          }),
          fetchSellerActionProposals(activeSession.accessToken, 'ALL', {
            shop: myShop,
            products: myProducts,
            orders: myOrders,
            reviews: revRes.items,
          }),
        ]);
        setOverview(ov);
        setProposalsData(ap);
        setUnrepliedReviewCount(revRes.unrepliedCount || ov.todoCounts.unrepliedReviews);
      } catch (err) {
        setBanner({
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'Không tải được dữ liệu Kênh Người Bán.',
        });
      } finally {
        setLoading(false);
      }
    },
    [analyticsDays],
  );

  useEffect(() => {
    if (session && session.user.role === 'SELLER') {
      void loadWorkspace(session, analyticsDays);
    }
  }, [session, analyticsDays, loadWorkspace]);

  async function handleQuickDemoLogin(demoEmail: string) {
    setLoading(true);
    setBanner(null);
    try {
      const s = await loginAccount(demoEmail, 'Password123!');
      saveSession(s);
      setSession(s);
      setActiveSection('overview');
    } catch (err) {
      setBanner({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Tài khoản này chưa được seed hoặc sai mật khẩu.',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setBanner(null);
    try {
      const s =
        authMode === 'login'
          ? await loginAccount(email, password)
          : await registerSellerAccount({
              email,
              password,
              fullName,
              shopName: registerShopName,
            });
      if (s.user.role !== 'SELLER') {
        throw new Error('Tài khoản này không có quyền Chủ shop (SELLER).');
      }
      saveSession(s);
      setSession(s);
      setActiveSection('overview');
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xác thực thất bại.',
      });
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    saveSession(null);
    setSession(null);
    setShop(null);
    setProducts([]);
    setOrders([]);
    setReviews([]);
    setOverview(null);
    setInventorySnapshot(null);
    setPlaybookProposal(null);
    setListingDoctorSnapshot(null);
    setRadarSnapshot(null);
    setProposalsData(null);
    setModerationNotices([]);
    setModerationReadMap({});
    setActiveModerationNotice(null);
    setAlertBellOpen(false);
  }

  function mapCanvasTabToNav(tab: SellerCanvasTab): SellerNavSection {
    if (tab === 'PLAYBOOK') return 'ai_playbook';
    if (tab === 'INVENTORY') return 'ai_inventory';
    if (tab === 'DOCTOR') return 'ai_doctor';
    return 'ai_radar';
  }

  function handleOpenProposalDestination(prop: ActionProposalDto) {
    setAlertBellOpen(false);
    setMobileMenuOpen(false);
    if (prop.type === 'INVENTORY_RESTOCK') {
      setActiveSection('ai_inventory');
      return;
    }
    if (prop.type === 'LISTING_DOCTOR_PATCH') {
      setOptimizerArea('KHU_B');
      setActiveSection('ai_optimizer');
      return;
    }
    setOptimizerArea('KHU_C');
    setActiveSection('ai_optimizer');
  }

  function handleSelectSection(key: SellerNavSection) {
    setAlertBellOpen(false);
    setMobileMenuOpen(false);
    if (key === 'ai_inventory_dashboard') {
      setActiveSection('ai_inventory');
      return;
    }
    if (key === 'product_new') {
      setActiveSection('products');
      setProductsInitialFilter('ALL');
      setIsCreatingProduct(true);
      setProductsNewSignal((n) => n + 1);
      return;
    }
    if (key === 'orders') {
      setOrdersInitialStatus('ALL');
    }
    if (key === 'products') {
      setProductsInitialFilter('ALL');
      setProductsListSignal((n) => n + 1);
      setIsCreatingProduct(false);
    }
    if (key === 'reviews') {
      setReviewsInitialStatus('all');
    }
    setActiveSection(key);
  }

  // Unauthenticated Seller Gate
  if (!session || session.user.role !== 'SELLER') {
    const mallAccounts = SELLER_DEMO_ACCOUNTS.filter((a) => a.isMallSprint4);
    const legacyAccounts = SELLER_DEMO_ACCOUNTS.filter((a) => !a.isMallSprint4);

    return (
      <div className="sc-auth-page">
        <div className="sc-auth-card">
          <div className="sc-auth-brand">
            <ZendoLogo size="lg" subtitle="Kênh Người Bán" />
            <p style={{ marginTop: 8 }}>Quản lý sản phẩm, đơn hàng và doanh thu gian hàng trên Zendo</p>
          </div>

          {banner && (
            <div className={`sc-alert ${banner.type === 'ok' ? 'is-ok' : 'is-err'}`}>
              {banner.type === 'ok' ? (
                <CheckCircle size={17} weight="fill" />
              ) : (
                <WarningCircle size={17} weight="fill" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          <div className="sc-demo-group">
            <span className="sc-demo-title">Đăng nhập nhanh 3 Shop Mall chính thức:</span>
            <div className="sc-demo-mall-grid">
              {mallAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  className="sc-demo-mall-btn"
                  onClick={() => void handleQuickDemoLogin(acc.email)}
                >
                  <span
                    className="sc-demo-dot"
                    style={{ backgroundColor: acc.badgeColor }}
                  />
                  <div>
                    <strong>{acc.label}</strong>
                    <small>{acc.tag}</small>
                  </div>
                </button>
              ))}
            </div>

            <div className="sc-demo-legacy-row">
              <span>Tài khoản mẫu khác:</span>
              {legacyAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  className="sc-mini-btn"
                  onClick={() => void handleQuickDemoLogin(acc.email)}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sc-auth-tabs">
            <button
              type="button"
              className={authMode === 'login' ? 'is-active' : ''}
              onClick={() => setAuthMode('login')}
            >
              Đăng nhập tài khoản
            </button>
            <button
              type="button"
              className={authMode === 'register' ? 'is-active' : ''}
              onClick={() => setAuthMode('register')}
            >
              Mở Gian hàng mới
            </button>
          </div>

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="sc-auth-form">
            {authMode === 'register' && (
              <>
                <input
                  required
                  className="sc-input"
                  placeholder="Họ và tên Chủ shop"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <input
                  required
                  className="sc-input"
                  placeholder="Tên Gian hàng (VD: Atelier Beauty Official)"
                  value={registerShopName}
                  onChange={(e) => setRegisterShopName(e.target.value)}
                />
              </>
            )}
            <input
              required
              type="email"
              className="sc-input"
              placeholder="Email đăng nhập Chủ shop"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              required
              type="password"
              className="sc-input"
              placeholder="Mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="submit" disabled={loading} className="seller-btn-primary is-lg">
              {loading
                ? 'Đang đăng nhập...'
                : authMode === 'login'
                  ? 'Vào Kênh Người Bán'
                  : 'Đăng ký & Khởi tạo Shop'}
            </button>
          </form>

          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              fontSize: 12.5,
            }}
          >
            <Link
              to="/login?redirect=%2Fseller"
              style={{ color: '#2563eb', fontWeight: 700, textDecoration: 'none' }}
            >
              Đăng nhập qua trang Zendo (hỗ trợ Google) →
            </Link>
            <Link to="/" style={{ color: 'var(--ink-muted)', textDecoration: 'none' }}>
              ← Về Trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const headerInfo = SECTION_TITLES[activeSection];
  const unreadModerationCount = moderationNotices.filter((n) =>
    isSellerModerationUnread(n, moderationReadMap),
  ).length;
  const totalBellBadgeCount =
    (proposalsData?.urgentAlertCount ?? 0) + unreadModerationCount;

  const resolveNoticeTargetLabel = (notice: SellerModerationNotificationDto) => {
    if (notice.targetType === 'SHOP') {
      return shop?.name || `Gian hàng #${notice.targetId.slice(0, 8)}`;
    }
    if (notice.targetType === 'PRODUCT') {
      const matched = products.find((p) => p.id === notice.targetId);
      return matched ? matched.name : `Sản phẩm #${notice.targetId.slice(0, 8)}`;
    }
    return `Đánh giá #${notice.targetId.slice(0, 8)}`;
  };

  const handleOpenModerationNotice = (notice: SellerModerationNotificationDto) => {
    const nextRead = markSellerModerationRead(shop?.id, notice);
    setModerationReadMap(nextRead);
    setActiveModerationNotice(notice);
    setAlertBellOpen(false);
  };

  const handleMarkAllModerationRead = () => {
    const nextRead = markAllSellerModerationRead(shop?.id, moderationNotices);
    setModerationReadMap(nextRead);
  };

  return (
    <div className={`sc-shell ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {/* Sticky Top Seller Centre Navbar */}
      <header className="sc-topbar no-print">
        <div className="sc-topbar-left">
          <button
            type="button"
            className="sc-mobile-menu-btn"
            aria-label="Mở menu danh mục quản lý"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X size={20} weight="bold" /> : <List size={20} weight="bold" />}
          </button>

          <button
            type="button"
            className="sc-brand-btn"
            onClick={() => handleSelectSection('overview')}
          >
            <ZendoLogo size="sm" subtitle="Kênh Người Bán" />
          </button>
        </div>

        <div className="sc-topbar-right">
          <button
            type="button"
            className="ax-topbar-trigger"
            onClick={() => setSidekickOpen(true)}
            title="Mở Trợ lý Gian hàng MIXI"
          >
            <Sparkle size={15} weight="fill" aria-hidden="true" />
            <span>Trợ lý Gian hàng</span>
          </button>

          {shop && (
            <Link
              to={buildShopPath(shop)}
              target="_blank"
              className="sc-view-shop-pill"
              title="Xem Trang chủ Gian hàng phía Người mua"
            >
              <span>Xem Trang chủ Shop</span>
              <ArrowSquareOut size={14} weight="bold" />
            </Link>
          )}

          <button
            type="button"
            className="seller-refresh-btn"
            disabled={loading}
            onClick={() => void loadWorkspace(session, analyticsDays)}
          >
            <ArrowClockwise size={15} weight="bold" />
            <span className="hide-xs">{loading ? 'Đang đồng bộ...' : 'Làm mới'}</span>
          </button>

          <div className="sc-bell-anchor">
            <button
              type="button"
              className="sc-bell-btn"
              aria-label="Chuông cảnh báo & kiểm duyệt"
              title="Thông báo kiểm duyệt từ Sàn & Top-3 Việc Hôm Nay"
              onClick={() => setAlertBellOpen((v) => !v)}
            >
              <Bell size={17} weight="fill" />
              {totalBellBadgeCount > 0 && (
                <span className="sc-bell-badge">{totalBellBadgeCount}</span>
              )}
            </button>

            {alertBellOpen && (
              <div
                className="sc-bell-dropdown"
                role="dialog"
                aria-label="Thông báo kiểm duyệt và cảnh báo AI"
              >
                <div className="sc-bell-head">
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={15} weight="fill" color="#0752c7" aria-hidden="true" />
                    <span>Thông báo Sàn &amp; Vận hành ({totalBellBadgeCount})</span>
                  </strong>
                  <button
                    type="button"
                    className="sc-link-btn"
                    onClick={() => setAlertBellOpen(false)}
                  >
                    Đóng
                  </button>
                </div>

                <div className="sc-bell-section-label">
                  <span>
                    Kiểm duyệt của Shop ({unreadModerationCount} chưa đọc)
                  </span>
                  {moderationNotices.length > 0 && unreadModerationCount > 0 && (
                    <button
                      type="button"
                      className="sc-link-btn"
                      onClick={handleMarkAllModerationRead}
                    >
                      Đánh dấu đã đọc hết
                    </button>
                  )}
                </div>

                {moderationNotices.length === 0 ? (
                  <p className="sc-muted-text" style={{ margin: '10px 14px' }}>
                    Gian hàng hiện chưa có hồ sơ nhắc nhở hay hạn chế từ Sàn.
                  </p>
                ) : (
                  <div className="sc-bell-list">
                    {moderationNotices.map((notice) => {
                      const unread = isSellerModerationUnread(
                        notice,
                        moderationReadMap,
                      );
                      const reasonLabel =
                        REASON_CODE_LABELS_VI[
                          notice.reasonCode as keyof typeof REASON_CODE_LABELS_VI
                        ] ?? notice.reasonCode;
                      const actionLabel = notice.action
                        ? ACTION_LABELS_VI[notice.action] ?? notice.action
                        : 'Đang chờ xem xét';
                      return (
                        <button
                          key={notice.id}
                          type="button"
                          className={`sc-bell-item ${unread ? 'is-unread' : ''}`}
                          onClick={() => handleOpenModerationNotice(notice)}
                        >
                          <span className="sc-bell-icon">
                            <ShieldCheck
                              size={16}
                              weight="fill"
                              color={
                                notice.action === 'RESTRICT' ||
                                notice.action === 'HIDE_REVIEW'
                                  ? '#dc2626'
                                  : notice.action === 'RESTORE_SALE' ||
                                      notice.action === 'RESTORE_REVIEW' ||
                                      notice.action === 'CLEAR_FLAG'
                                    ? '#047857'
                                    : '#d97706'
                              }
                            />
                          </span>
                          <div>
                            <b>
                              [{TARGET_TYPE_LABELS_VI[notice.targetType]}]{' '}
                              {resolveNoticeTargetLabel(notice)}
                              {unread && (
                                <span
                                  className="sc-bell-unread-dot"
                                  aria-label="Chưa đọc"
                                />
                              )}
                            </b>
                            <small>
                              {actionLabel} · {reasonLabel} ·{' '}
                              {CASE_STATUS_LABELS_VI[notice.status]}
                            </small>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="sc-bell-section-label">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Fire size={14} weight="fill" color="#c81e2b" aria-hidden="true" />
                    <span>Cảnh báo AI hôm nay</span>
                  </span>
                  <button
                    type="button"
                    className="sc-link-btn"
                    onClick={() => {
                      setAlertBellOpen(false);
                      setOptimizerArea('KHU_C');
                      setActiveSection('ai_optimizer');
                    }}
                  >
                    Trung tâm Tự hành →
                  </button>
                </div>

                {(proposalsData?.top3Today ?? []).length === 0 ? (
                  <p className="sc-muted-text" style={{ margin: '10px 14px' }}>
                    Gian hàng đang vận hành ổn định, chưa có cảnh báo gấp.
                  </p>
                ) : (
                  <div className="sc-bell-list">
                    {(proposalsData?.top3Today ?? []).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="sc-bell-item"
                        onClick={() => handleOpenProposalDestination(p)}
                      >
                        <span className="sc-bell-icon">
                          {p.confidenceLevel === 'HIGH' ? (
                            <Fire size={16} weight="fill" color="#e11d48" />
                          ) : (
                            <WarningCircle size={16} weight="fill" color="#d97706" />
                          )}
                        </span>
                        <div>
                          <b>{p.title}</b>
                          <small>
                            Ước tính +{formatVnd(p.estimatedImpactVnd)} · Độ tin cậy:{' '}
                            {p.confidenceLevel === 'HIGH'
                              ? 'Cao'
                              : p.confidenceLevel === 'MEDIUM'
                                ? 'Trung bình'
                                : 'Thấp'}
                          </small>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sc-user-chip">
            {shop?.logoUrl ? (
              <img src={shop.logoUrl} alt="" className="sc-user-avatar" />
            ) : (
              <ShieldCheck size={16} weight="fill" color="#0752c7" aria-hidden="true" />
            )}
            <div>
              <strong>{shop?.name || session.user.fullName}</strong>
              <small className="hide-xs">{session.user.fullName}</small>
            </div>
          </div>

          <button
            type="button"
            className="sc-logout-btn"
            onClick={handleLogout}
            title="Đăng xuất / Đổi tài khoản Shop"
          >
            <SignOut size={16} weight="bold" />
            <span className="hide-xs">Đăng xuất</span>
          </button>
        </div>
      </header>

      <div className="sc-body-frame">
        {/* Left Collapsible 7-Group Sidebar */}
        <aside
          className={`sc-sidebar no-print ${mobileMenuOpen ? 'is-mobile-open' : ''}`}
          aria-label="Menu chức năng Kênh Người Bán"
        >
          <div className="sc-sidebar-collapse-row">
            {!sidebarCollapsed && <span>8 NHÓM VẬN HÀNH</span>}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            >
              {sidebarCollapsed ? (
                <CaretRight size={14} weight="bold" />
              ) : (
                <CaretLeft size={14} weight="bold" />
              )}
            </button>
          </div>

          <nav className="sc-sidebar-nav">
            {SIDEBAR_GROUPS.map((grp) => (
              <div key={grp.id} className="sc-nav-group">
                {!sidebarCollapsed && <div className="sc-nav-group-label">{grp.label}</div>}
                {grp.items.map((item) => {
                  const isActive =
                    item.key === 'product_new'
                      ? activeSection === 'products' && isCreatingProduct
                      : item.key === 'products'
                        ? activeSection === 'products' && !isCreatingProduct
                        : activeSection === item.key;

                  const badgeValue =
                    item.key === 'orders'
                      ? pendingOrderCount
                      : item.key === 'reviews'
                        ? unrepliedReviewCount
                        : item.key === 'products'
                          ? products.length
                          : 0;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={item.label}
                      className={`sc-nav-item ${isActive ? 'is-active' : ''}`}
                      onClick={() => handleSelectSection(item.key)}
                    >
                      <span className="sc-nav-icon">{item.icon}</span>
                      {!sidebarCollapsed && (
                        <>
                          <span className="sc-nav-label">{item.label}</span>
                          {item.sprint5Soon ? (
                            <span className="sc-soon-tag">Mới</span>
                          ) : badgeValue > 0 ? (
                            <span className="sc-nav-badge">{badgeValue}</span>
                          ) : null}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Workspace Stage */}
        <main className="sc-main-stage">
          <div className="sc-stage-header no-print">
            <div>
              <h1>{headerInfo.title}</h1>
              <p>{headerInfo.sub}</p>
            </div>
          </div>

          {banner && (
            <div
              className={`sc-alert ${banner.type === 'ok' ? 'is-ok' : 'is-err'}`}
              role="status"
            >
              {banner.type === 'ok' ? (
                <CheckCircle size={17} weight="fill" />
              ) : (
                <WarningCircle size={17} weight="fill" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          {activeSection === 'overview' && (
            <SellerOverviewTab
              overview={overview}
              top3Today={proposalsData?.top3Today ?? []}
              loading={loading}
              days={analyticsDays}
              onDaysChange={(nextDays) => setAnalyticsDays(nextDays)}
              onJumpOrders={(status: 'ALL' | OrderStatus) => {
                setOrdersInitialStatus(status);
                setActiveSection('orders');
              }}
              onJumpProducts={(filter: ProductQuickFilter) => {
                setProductsInitialFilter(filter);
                setActiveSection('products');
              }}
              onJumpReviews={(replyStatus) => {
                setReviewsInitialStatus(replyStatus);
                setActiveSection('reviews');
              }}
              onNavigateSection={(sec) => handleSelectSection(sec)}
              onOpenProposalAction={(prop) => handleOpenProposalDestination(prop)}
            />
          )}

          {activeSection === 'orders' && (
            <SellerOrdersTab
              token={session.accessToken}
              shopId={shop?.id ?? session.user.shopId}
              initialStatusFilter={ordersInitialStatus}
              onPendingCountChange={(count) => setPendingOrderCount(count)}
            />
          )}

          {activeSection === 'products' && (
            <SellerProductsTab
              token={session.accessToken}
              products={products}
              initialFilter={productsInitialFilter}
              openNewFormSignal={productsNewSignal}
              openListSignal={productsListSignal}
              aiSnapPrefill={aiSnapPrefill}
              onConsumeAiPrefill={() => setAiSnapPrefill(null)}
              onCreatingNewChange={setIsCreatingProduct}
              onRefreshProducts={() => loadWorkspace(session, analyticsDays)}
            />
          )}

          {activeSection === 'decoration' && (
            <SellerDecorationTab
              token={session.accessToken}
              shop={shop}
              products={products}
              onDecorationPublished={() => loadWorkspace(session, analyticsDays)}
            />
          )}

          {activeSection === 'marketing' && (
            <SellerMarketingTab
              token={session.accessToken}
              shop={shop}
              onVouchersSaved={() => loadWorkspace(session, analyticsDays)}
            />
          )}

          {activeSection === 'platform_campaigns' && (
            <SellerPlatformCampaignsTab token={session.accessToken} />
          )}

          {activeSection === 'reviews' && (
            <SellerReviewsTab
              token={session.accessToken}
              shop={shop}
              products={products}
              initialReplyStatus={reviewsInitialStatus}
              onUnrepliedChange={(c) => setUnrepliedReviewCount(c)}
            />
          )}

          {activeSection === 'finance' && <SellerFinanceTab overview={overview} />}

          {(activeSection === 'settings' || activeSection === 'shipping_settings') && (
            <SellerSettingsTab
              token={session.accessToken}
              shop={shop}
              focusMode={activeSection}
              onSaved={() => loadWorkspace(session, analyticsDays)}
            />
          )}

          {(activeSection === 'ai_playbook' ||
            activeSection === 'ai_inventory' ||
            activeSection === 'ai_inventory_dashboard' ||
            activeSection === 'ai_doctor' ||
            activeSection === 'ai_radar') && (
            <SellerIntelligenceCanvas
              token={session.accessToken}
              shop={shop}
              products={products}
              reviews={reviews}
              activeTab={
                activeSection === 'ai_playbook'
                  ? 'PLAYBOOK'
                  : activeSection === 'ai_inventory' || activeSection === 'ai_inventory_dashboard'
                    ? 'INVENTORY'
                    : activeSection === 'ai_doctor'
                      ? 'DOCTOR'
                      : 'RADAR'
              }
              onChangeTab={(tab) => setActiveSection(mapCanvasTabToNav(tab))}
              inventoryData={inventorySnapshot}
              onInventoryChange={setInventorySnapshot}
              playbookData={playbookProposal}
              onPlaybookChange={setPlaybookProposal}
              doctorData={listingDoctorSnapshot}
              onDoctorChange={setListingDoctorSnapshot}
              radarData={radarSnapshot}
              onRadarChange={setRadarSnapshot}
              onRefreshWorkspace={() => loadWorkspace(session, analyticsDays)}
              onFeedback={(msg) => setBanner({ type: 'ok', text: msg })}
              onOpenDecoration={() => handleSelectSection('decoration')}
              onOpenChat={() => setSidekickOpen(true)}
              techMode={techMode}
              onToggleTechMode={() => setTechMode((v) => !v)}
            />
          )}

          {activeSection === 'ai_optimizer' && (
            <SellerAiOptimizerTab
              token={session.accessToken}
              shop={shop}
              products={products}
              orders={orders}
              reviews={reviews}
              initialArea={optimizerArea}
              initialProposalsData={proposalsData}
              onProposalsUpdated={(nextData) => setProposalsData(nextData)}
              onJumpReviews={() => {
                setReviewsInitialStatus('unreplied');
                setActiveSection('reviews');
              }}
            />
          )}
        </main>
      </div>

      <SellerAiAssistantDrawer
        open={sidekickOpen}
        onOpen={() => setSidekickOpen(true)}
        onClose={() => setSidekickOpen(false)}
        token={session.accessToken}
        shop={shop}
        products={products}
        activeSection={activeSection}
        pendingAlertCount={pendingOrderCount + unrepliedReviewCount}
        hideFloatingFab={
          activeSection === 'ai_playbook' ||
          activeSection === 'ai_inventory' ||
          activeSection === 'ai_doctor' ||
          activeSection === 'ai_radar'
        }
        onNavigateSection={(sec) => handleSelectSection(sec)}
        onRefreshWorkspace={() => loadWorkspace(session, analyticsDays)}
        onPrefillNewProduct={(payload) => {
          setAiSnapPrefill(payload);
          setActiveSection('products');
        }}
        onSyncAiTool={(payload) => {
          if (payload.inventorySnapshot) setInventorySnapshot(payload.inventorySnapshot);
          if (payload.playbookProposal) setPlaybookProposal(payload.playbookProposal);
          if (payload.listingDoctorSnapshot) setListingDoctorSnapshot(payload.listingDoctorSnapshot);
          if (payload.radarSnapshot) setRadarSnapshot(payload.radarSnapshot);
          if (payload.canvasHint) {
            setActiveSection(mapCanvasTabToNav(payload.canvasHint));
          }
        }}
      />

      {activeModerationNotice && (
        <div
          className="sc-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModerationNotice(null);
          }}
        >
          <div
            className="sc-mod-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết thông báo kiểm duyệt gian hàng"
          >
            <div className="sc-panel-head">
              <div>
                <span className="sc-soft-badge">
                  Hồ sơ kiểm duyệt thuộc shop {shop?.name || session.user.fullName}
                </span>
                <h3 style={{ margin: '6px 0 0' }}>
                  {TARGET_TYPE_LABELS_VI[activeModerationNotice.targetType]}:{' '}
                  {resolveNoticeTargetLabel(activeModerationNotice)}
                </h3>
              </div>
              <button
                type="button"
                className="seller-refresh-btn"
                onClick={() => setActiveModerationNotice(null)}
              >
                Đóng
              </button>
            </div>

            <div className="sc-mod-meta-grid">
              <div className="sc-mod-meta-cell">
                <small>Mã hồ sơ</small>
                <strong>{activeModerationNotice.id}</strong>
              </div>
              <div className="sc-mod-meta-cell">
                <small>Trạng thái hồ sơ</small>
                <strong>
                  {CASE_STATUS_LABELS_VI[activeModerationNotice.status]} (Đã đánh
                  dấu đã đọc)
                </strong>
              </div>
              <div className="sc-mod-meta-cell">
                <small>Quyết định từ Quản trị Sàn</small>
                <strong>
                  {activeModerationNotice.action
                    ? ACTION_LABELS_VI[activeModerationNotice.action] ??
                      activeModerationNotice.action
                    : 'Đang chờ Admin xử lý'}
                </strong>
              </div>
              <div className="sc-mod-meta-cell">
                <small>Lý do chuẩn hóa</small>
                <strong>
                  {REASON_CODE_LABELS_VI[
                    activeModerationNotice.reasonCode as keyof typeof REASON_CODE_LABELS_VI
                  ] ?? activeModerationNotice.reasonCode}
                </strong>
              </div>
            </div>

            <div className="sc-info-banner">
              <span>
                <strong>Cập nhật lúc:</strong>{' '}
                {new Date(activeModerationNotice.updatedAt).toLocaleString('vi-VN')}
                {' · '}
                {activeModerationNotice.action === 'RESTRICT'
                  ? 'Đối tượng đang bị Sàn tạm gỡ/hạn chế bán và ẩn khỏi kết quả Buyer. Chủ shop cần khắc phục theo lý do trên và chờ Admin mở bán lại (không thể tự gỡ lệnh).'
                  : activeModerationNotice.action === 'RESTORE_SALE'
                    ? 'Sàn đã mở bán lại đối tượng này (nếu bạn tự đặt INACTIVE trước đó thì trạng thái ẩn của bạn vẫn được giữ nguyên).'
                    : 'Chỉ hiển thị các hồ sơ thuộc quyền quản lý của gian hàng hiện tại.'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {activeModerationNotice.targetType === 'PRODUCT' && (
                <button
                  type="button"
                  className="seller-refresh-btn"
                  onClick={() => {
                    setActiveModerationNotice(null);
                    setActiveSection('products');
                  }}
                >
                  Đi tới Danh sách Sản phẩm
                </button>
              )}
              {activeModerationNotice.targetType === 'REVIEW' && (
                <button
                  type="button"
                  className="seller-refresh-btn"
                  onClick={() => {
                    setActiveModerationNotice(null);
                    setActiveSection('reviews');
                  }}
                >
                  Đi tới Trung tâm Đánh giá
                </button>
              )}
              <button
                type="button"
                className="seller-btn-primary"
                onClick={() => setActiveModerationNotice(null)}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
