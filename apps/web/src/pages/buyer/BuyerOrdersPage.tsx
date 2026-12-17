import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowClockwise,
  ArrowSquareOut,
  Bell,
  CaretDown,
  Check,
  CheckCircle,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Heart,
  House,
  Lightning,
  MagnifyingGlass,
  MapPin,
  MapTrifold,
  Package,
  PencilSimple,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SignIn,
  SignOut,
  Star,
  Storefront,
  Ticket,
  Truck,
  UserCircle,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { BuyerAuthModal } from '../../components/BuyerAuthModal';
import { ASPECT_LABELS_VI } from '../../components/ProductTrustRadarCard';
import { ReviewFormModal } from '../../components/ReviewFormModal';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { ZendoLogo } from '../../components/ZendoLogo';
import { buildShopPath, formatVnd } from '../../services/catalogApi';
import {
  addCartItem,
  BuyerAuthSession,
  BuyerOrderDto,
  BuyerProfileDto,
  BuyerReviewDto,
  cancelBuyerOrder,
  confirmBuyerOrderReceived,
  fetchCart,
  fetchMyOrders,
  fetchMyProfile,
  fetchMyReviews,
  loadBuyerSession,
  OrderItemDto,
  OrderStatus,
  PAYMENT_METHOD_LABELS,
  RetryPaymentResponseDto,
  retryCheckoutSessionPayment,
  ReviewMutationResultDto,
  saveBuyerSession,
  ShippingChannel,
  simulateCheckoutSessionVnpay,
  verifyVnpayReturnQuery,
} from '../../services/orderApi';
import '../../styles/buyer.css';
import '../../styles/buyer-orders.css';

const OrderRouteMap = lazy(() =>
  import('../../components/OrderRouteMap').then(({ OrderRouteMap }) => ({
    default: OrderRouteMap,
  })),
);

const ORDERS_PER_PAGE = 10;

type FilterTab = 'ALL' | OrderStatus | 'AWAITING_PAYMENT' | 'NEEDS_REVIEW';
type OrderSortMode = 'newest' | 'amount_desc' | 'oldest';

const FILTER_TABS: Array<{ value: FilterTab; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'AWAITING_PAYMENT', label: 'Chờ thanh toán' },
  { value: 'PENDING_CONFIRM', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đang chuẩn bị' },
  { value: 'SHIPPING', label: 'Đang giao' },
  { value: 'COMPLETED', label: 'Đã giao' },
  { value: 'NEEDS_REVIEW', label: 'Chờ đánh giá' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const SORT_OPTIONS: Array<{ value: OrderSortMode; label: string }> = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'amount_desc', label: 'Giá trị cao nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
];

const SHIPPING_CHANNEL_LABELS: Record<ShippingChannel, string> = {
  STANDARD: 'Giao Tiêu chuẩn',
  EXPRESS_2H: 'Giao Nhanh 2H',
};

const ORDER_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'PENDING_CONFIRM', label: 'Chờ xác nhận' },
  { key: 'CONFIRMED', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'COMPLETED', label: 'Đã giao' },
];

const STATUS_STEP_INDEX: Record<OrderStatus, number> = {
  PENDING_CONFIRM: 0,
  CONFIRMED: 1,
  SHIPPING: 2,
  COMPLETED: 3,
  CANCELLED: -1,
};

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; toneClass: string }
> = {
  PENDING_CONFIRM: { label: 'Chờ shop xác nhận', toneClass: 'is-pending' },
  CONFIRMED: { label: 'Shop đang chuẩn bị', toneClass: 'is-confirmed' },
  SHIPPING: { label: 'Đang giao hàng', toneClass: 'is-shipping' },
  COMPLETED: { label: 'Giao thành công', toneClass: 'is-completed' },
  CANCELLED: { label: 'Đã hủy', toneClass: 'is-cancelled' },
};

function needsPayment(order: BuyerOrderDto): boolean {
  return (
    order.paymentMethod !== 'COD' &&
    order.paymentStatus === 'UNPAID' &&
    order.orderStatus !== 'CANCELLED'
  );
}

function getTotalOrderSavings(order: BuyerOrderDto): number {
  const shopVoucher = order.voucherDiscount ?? 0;
  const platformVoucher = order.platformVoucherDiscount ?? 0;
  return Math.max(0, shopVoucher + platformVoucher);
}

function searchable(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function computeMemberTier(totalSpentVnd: number): {
  name: string;
  nextName: string | null;
  progressPct: number;
  remainingVnd: number;
} {
  if (totalSpentVnd >= 5_000_000) {
    return { name: 'Bạch Kim MIXI', nextName: null, progressPct: 100, remainingVnd: 0 };
  }
  if (totalSpentVnd >= 2_000_000) {
    const pct = Math.min(99, Math.round(((totalSpentVnd - 2_000_000) / 3_000_000) * 100));
    return {
      name: 'Thành viên Vàng',
      nextName: 'Bạch Kim MIXI',
      progressPct: pct,
      remainingVnd: 5_000_000 - totalSpentVnd,
    };
  }
  if (totalSpentVnd >= 500_000) {
    const pct = Math.min(99, Math.round(((totalSpentVnd - 500_000) / 1_500_000) * 100));
    return {
      name: 'Thành viên Bạc',
      nextName: 'Thành viên Vàng',
      progressPct: pct,
      remainingVnd: 2_000_000 - totalSpentVnd,
    };
  }
  const pct = Math.min(99, Math.round((totalSpentVnd / 500_000) * 100));
  return {
    name: 'Thành viên Mới',
    nextName: 'Thành viên Bạc',
    progressPct: pct,
    remainingVnd: 500_000 - totalSpentVnd,
  };
}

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

function formatDurationVi(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  if (minutes < 60) return `~${Math.round(minutes)} phút`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs >= 24) {
    const days = Math.max(1, Math.round(hrs / 24));
    return `~${days} ngày`;
  }
  return mins > 0 ? `~${hrs}g ${mins}p` : `~${hrs} giờ`;
}

function canRenderRouteMap(order: BuyerOrderDto): boolean {
  return (
    !needsPayment(order) &&
    order.orderStatus !== 'CANCELLED' &&
    [
      order.pickupAddress?.lat,
      order.pickupAddress?.lng,
      order.shippingAddress?.lat,
      order.shippingAddress?.lng,
    ].every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

function isOfficialShop(shopName: string): boolean {
  return /official|mall|chính hãng/i.test(shopName);
}

function OrderSortDropdown({
  value,
  onChange,
}: {
  value: OrderSortMode;
  onChange: (next: OrderSortMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (ref.current && !ref.current.contains(ev.target as Node)) setOpen(false);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const active = SORT_OPTIONS.find((opt) => opt.value === value) ?? SORT_OPTIONS[0];

  return (
    <div className={`bo-sort-menu ${open ? 'is-open' : ''}`} ref={ref}>
      <button
        type="button"
        className="bo-sort-trigger"
        aria-label="Sắp xếp đơn mua"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>{active.label}</span>
        <CaretDown size={13} weight="bold" className="bo-sort-caret" aria-hidden="true" />
      </button>
      {open && (
        <ul className="bo-sort-list" role="listbox" aria-label="Sắp xếp đơn mua">
          {SORT_OPTIONS.map((opt) => {
            const selected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`bo-sort-item ${selected ? 'is-selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {selected && <Check size={13} weight="bold" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function BuyerOrdersPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<BuyerAuthSession | null>(() =>
    loadBuyerSession(),
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [orders, setOrders] = useState<BuyerOrderDto[]>([]);
  const [myReviews, setMyReviews] = useState<BuyerReviewDto[]>([]);
  const [profile, setProfile] = useState<BuyerProfileDto | null>(null);
  const [cartCount, setCartCount] = useState(0);

  const returnParams = new URLSearchParams(location.search);
  const sepayReturn = returnParams.get('sepay');
  const sepayCheckoutId = returnParams.get('checkout');
  const sepayOrders = orders.filter(
    (order) =>
      order.paymentMethod === 'SEPAY_SANDBOX' &&
      order.checkoutSessionId === sepayCheckoutId,
  );
  const sepayPaid =
    sepayOrders.length > 0 &&
    sepayOrders.every((order) => order.paymentStatus === 'PAID');

  const [loading, setLoading] = useState(Boolean(session));
  const requestId = useRef(0);
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<OrderSortMode>('newest');
  const [displayLimit, setDisplayLimit] = useState(ORDERS_PER_PAGE);
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [rebuyBusyId, setRebuyBusyId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);
  const [drawerFocusMap, setDrawerFocusMap] = useState(false);
  const mapSectionRef = useRef<HTMLDivElement>(null);

  const [banner, setBanner] = useState<{
    type: 'ok' | 'err' | 'warn';
    text: string;
    actionHref?: string;
    actionLabel?: string;
  } | null>(null);

  const [retrySessionInfo, setRetrySessionInfo] =
    useState<RetryPaymentResponseDto | null>(null);
  const [retrySimBusy, setRetrySimBusy] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    item: OrderItemDto;
    existingReview: BuyerReviewDto | null;
  } | null>(null);

  const loadData = useCallback(async (activeSession: BuyerAuthSession) => {
    const current = ++requestId.current;
    setLoading(true);
    try {
      const [orderList, reviewList, profileData, cartData] = await Promise.all([
        fetchMyOrders(activeSession.accessToken),
        fetchMyReviews(activeSession.accessToken).catch(() => []),
        fetchMyProfile(activeSession.accessToken).catch(() => null),
        fetchCart(activeSession.accessToken).catch(() => null),
      ]);
      if (current !== requestId.current) return;
      setOrders(orderList);
      setMyReviews(reviewList);
      if (profileData) setProfile(profileData);
      if (cartData) {
        setCartCount(cartData.totalItems ?? 0);
      }
    } catch (err) {
      if (current !== requestId.current) return;
      setBanner({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không tải được danh sách đơn mua của bạn.',
      });
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      void loadData(session);
    }
  }, [session, loadData]);

  // Verify VNPay Sandbox redirect return if route is `/orders/vnpay-return?...`
  useEffect(() => {
    if (!location.search.includes('vnp_TxnRef')) return;
    let cancelled = false;
    void verifyVnpayReturnQuery(location.search)
      .then((res) => {
        if (cancelled) return;
        setBanner({
          type: res.paid ? 'ok' : 'warn',
          text: res.paid
            ? `Thanh toán VNPay thành công (Mã GD: ${res.transactionNo}). Đơn hàng đã được xác nhận thanh toán!`
            : 'Thanh toán VNPay chưa hoàn tất. Đơn hàng vẫn được giữ ở trạng thái chờ thanh toán để bạn thử lại.',
        });
        if (session) {
          void loadData(session);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBanner({
            type: 'err',
            text:
              err instanceof Error
                ? err.message
                : 'Chưa xác minh được kết quả thanh toán.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [location.search, session, loadData]);

  // Close Slide-over Drawer with Escape + scroll to Map if opened via "Xem lộ trình"
  useEffect(() => {
    if (!drawerOrderId) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setDrawerOrderId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    if (drawerFocusMap) {
      const t = window.setTimeout(() => {
        mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
      return () => {
        document.removeEventListener('keydown', onKeyDown);
        window.clearTimeout(t);
      };
    }
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOrderId, drawerFocusMap]);

  const reviewByOrderItemKey = useMemo(() => {
    const map = new Map<string, BuyerReviewDto>();
    for (const r of myReviews) {
      map.set(`${r.orderId}::${r.orderItemId}`, r);
    }
    return map;
  }, [myReviews]);

  const ordersNeedingReviews = useMemo(
    () =>
      new Set(
        orders
          .filter(
            (order) =>
              order.paymentMethod !== 'SEPAY_SANDBOX' &&
              order.orderStatus === 'COMPLETED' &&
              order.items.some(
                (item) =>
                  !item.isReviewed &&
                  !reviewByOrderItemKey.has(`${order.id}::${item.orderItemId}`),
              ),
          )
          .map((order) => order.id),
      ),
    [orders, reviewByOrderItemKey],
  );

  const countsByTab = useMemo(() => {
    const counts: Record<FilterTab, number> = {
      ALL: orders.length,
      AWAITING_PAYMENT: 0,
      PENDING_CONFIRM: 0,
      CONFIRMED: 0,
      SHIPPING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      NEEDS_REVIEW: ordersNeedingReviews.size,
    };
    for (const order of orders) {
      if (needsPayment(order)) counts.AWAITING_PAYMENT += 1;
      else counts[order.orderStatus] += 1;
    }
    return counts;
  }, [orders, ordersNeedingReviews]);

  const orderStats = useMemo(() => {
    let activeCount = 0;
    let totalSpent = 0;
    let totalSaved = 0;
    for (const order of orders) {
      if (order.orderStatus !== 'CANCELLED') {
        totalSpent += order.grandTotal;
        totalSaved += getTotalOrderSavings(order);
      }
      if (
        !needsPayment(order) &&
        (order.orderStatus === 'PENDING_CONFIRM' ||
          order.orderStatus === 'CONFIRMED' ||
          order.orderStatus === 'SHIPPING')
      ) {
        activeCount += 1;
      }
    }
    const actionNeededCount = countsByTab.AWAITING_PAYMENT + countsByTab.NEEDS_REVIEW;
    return { activeCount, actionNeededCount, totalSpent, totalSaved };
  }, [orders, countsByTab]);

  const memberTier = useMemo(
    () => computeMemberTier(orderStats.totalSpent),
    [orderStats.totalSpent],
  );

  const filteredOrders = useMemo(() => {
    const term = searchable(query);
    const list = orders.filter((order) => {
      if (filterTab === 'AWAITING_PAYMENT' && !needsPayment(order)) return false;
      if (filterTab === 'NEEDS_REVIEW' && !ordersNeedingReviews.has(order.id)) {
        return false;
      }
      if (
        filterTab !== 'ALL' &&
        filterTab !== 'AWAITING_PAYMENT' &&
        filterTab !== 'NEEDS_REVIEW' &&
        (order.orderStatus !== filterTab || needsPayment(order))
      ) {
        return false;
      }

      return (
        !term ||
        [
          order.orderCode,
          order.shopName,
          ...order.items.map((item) => item.productName),
        ].some((value) => searchable(value).includes(term))
      );
    });

    const sorted = [...list];
    if (sortMode === 'amount_desc') {
      sorted.sort((a, b) => b.grandTotal - a.grandTotal);
    } else if (sortMode === 'oldest') {
      sorted.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    } else {
      sorted.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }
    return sorted;
  }, [orders, filterTab, query, sortMode, ordersNeedingReviews]);

  const drawerOrder = useMemo(
    () => orders.find((o) => o.id === drawerOrderId) ?? null,
    [orders, drawerOrderId],
  );

  function selectFilter(value: FilterTab) {
    setFilterTab(value);
    setDisplayLimit(ORDERS_PER_PAGE);
  }

  function openOrderDrawer(orderId: string, focusMap = false) {
    setDrawerFocusMap(focusMap);
    setDrawerOrderId(orderId);
  }

  function handleCopyCode(code: string) {
    void navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    window.setTimeout(() => {
      setCopiedCode((cur) => (cur === code ? null : cur));
    }, 1800);
  }

  async function handleBuyAgain(order: BuyerOrderDto) {
    if (!session) return;
    setRebuyBusyId(order.id);
    setBanner(null);
    let addedCount = 0;
    let lastCartCount = cartCount;
    try {
      for (const item of order.items) {
        try {
          const cart = await addCartItem(session.accessToken, {
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
          });
          addedCount += 1;
          lastCartCount = cart.totalItems ?? lastCartCount;
        } catch {
          // Continue adding remaining items if one SKU is out of stock
        }
      }
      setCartCount(lastCartCount);
      if (addedCount > 0) {
        setBanner({
          type: 'ok',
          text: `Đã thêm ${addedCount}/${order.items.length} sản phẩm từ đơn ${order.orderCode} vào giỏ hàng.`,
          actionHref: '/cart',
          actionLabel: 'Xem giỏ hàng',
        });
      } else {
        setBanner({
          type: 'warn',
          text: 'Các phân loại trong đơn này hiện tạm hết hàng. Bạn có thể chọn phân loại khác tại trang sản phẩm.',
        });
      }
    } finally {
      setRebuyBusyId(null);
    }
  }

  async function handleCancelOrder(order: BuyerOrderDto) {
    if (!session) return;
    if (
      !window.confirm(
        `Xác nhận hủy đơn ${order.orderCode} (${order.shopName})? Tồn kho sẽ được hoàn trả tự động.`,
      )
    ) {
      return;
    }
    setBusyOrderId(order.id);
    setBanner(null);
    try {
      const updated = await cancelBuyerOrder(session.accessToken, order.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setBanner({
        type: 'ok',
        text: `Đã hủy đơn ${updated.orderCode} và hoàn trả tồn kho cho gian hàng.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không hủy được đơn hàng.',
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleConfirmReceived(order: BuyerOrderDto) {
    if (!session) return;
    setBusyOrderId(order.id);
    setBanner(null);
    try {
      const updated = await confirmBuyerOrderReceived(
        session.accessToken,
        order.id,
      );
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setBanner({
        type: 'ok',
        text: `Đơn ${updated.orderCode} đã hoàn tất! Bạn đã có thể đánh giá sản phẩm ngay bên dưới.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không xác nhận nhận hàng được.',
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleRetryVnpay(order: BuyerOrderDto) {
    if (!session) return;
    setBusyOrderId(order.id);
    setBanner(null);
    try {
      const retryRes = await retryCheckoutSessionPayment(
        session.accessToken,
        order.checkoutSessionId,
      );
      setRetrySessionInfo(retryRes);
    } catch (err) {
      setBanner({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể khởi tạo lại liên kết thanh toán VNPay.',
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleSimulateRetryOutcome(outcome: 'SUCCESS' | 'FAILED') {
    if (!session || !retrySessionInfo) return;
    setRetrySimBusy(true);
    try {
      const sim = await simulateCheckoutSessionVnpay(
        session.accessToken,
        retrySessionInfo.checkoutSessionId,
        outcome,
      );
      setRetrySessionInfo(null);
      await loadData(session);
      setBanner({
        type: sim.paid ? 'ok' : 'warn',
        text: sim.paid
          ? `Thanh toán VNPay thành công (Mã GD ${sim.transactionNo}). Gian hàng đã có thể xác nhận đơn!`
          : 'Giao dịch VNPay chưa hoàn tất. Đơn hàng vẫn được giữ ở trạng thái chờ thanh toán.',
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không xử lý được thanh toán VNPay.',
      });
    } finally {
      setRetrySimBusy(false);
    }
  }

  function handleReviewSaved(res: ReviewMutationResultDto) {
    setReviewTarget(null);
    if (session) {
      void loadData(session);
    }
    const trustPct = res.productSummary?.trustScorePercent ?? 100;
    const trustRating =
      res.productSummary?.trustWeightedRating ??
      res.productSummary?.avgRating ??
      0;
    const isSuspicious = Boolean(res.review?.aiSummary?.isSuspicious);
    setBanner({
      type: isSuspicious ? 'warn' : 'ok',
      text: isSuspicious
        ? `Đánh giá đã lưu (${res.review?.editCount ? 'đã dùng hết 1 lượt sửa' : 'còn 1 lượt sửa'}) và đang chờ kiểm duyệt.`
        : `Đã lưu đánh giá xác thực · Độ tin cậy sản phẩm đạt ${trustPct}% (${trustRating.toFixed(2)} sao).`,
    });
  }

  function handleLogout() {
    requestId.current += 1;
    saveBuyerSession(null);
    setSession(null);
    setOrders([]);
    setMyReviews([]);
    setProfile(null);
    setCartCount(0);
    setDrawerOrderId(null);
    setQuery('');
    setFilterTab('ALL');
    setDisplayLimit(ORDERS_PER_PAGE);
    setBanner(null);
    setLoading(false);
    navigate('/');
  }

  const displayName = profile?.fullName || session?.user.fullName || 'Khách hàng';
  const avatarUrl = profile?.avatarUrl || null;

  return (
    <div className="bo-page">
      {/* Unified Storefront Utility Header */}
      <header className="bo-header">
        <div className="bo-wrap bo-header-inner">
          <div className="bo-header-left">
            <Link to="/" className="bo-brand" aria-label="MIXI, trang chủ">
              <ZendoLogo size="md" />
            </Link>
            <span className="bo-header-divider" aria-hidden="true" />
            <Heading level={1} className="bo-header-title">
              Đơn mua
            </Heading>
          </div>

          <div className="bo-header-actions">
            <Link to="/" className="bo-header-link">
              <House size={17} weight="duotone" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <Link to="/account" className="bo-header-link">
              <UserCircle size={17} weight="duotone" aria-hidden="true" />
              <span>Tài khoản</span>
            </Link>
            <Link to="/cart" className="bo-header-cart" aria-label={`Giỏ hàng, ${cartCount} sản phẩm`}>
              <ShoppingCart size={18} weight="bold" aria-hidden="true" />
              <span>Giỏ hàng</span>
              {cartCount > 0 && <b className="bo-cart-badge">{cartCount}</b>}
            </Link>
            <ThemeToggleButton compact />
            {session && (
              <button
                type="button"
                className="bo-header-icon-btn"
                title="Làm mới danh sách đơn"
                aria-label="Làm mới danh sách đơn"
                disabled={loading}
                onClick={() => {
                  setBanner(null);
                  void loadData(session);
                }}
              >
                <ArrowClockwise size={17} weight="bold" className={loading ? 'is-spinning' : ''} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="bo-wrap bo-body">
        {sepayReturn && sepayOrders.length > 0 && (
          <div className={`bo-banner ${sepayPaid ? 'is-ok' : 'is-info'}`} role="status">
            <CheckCircle size={18} weight="fill" aria-hidden="true" />
            <span>
              {sepayPaid
                ? 'SePay đã xác nhận thanh toán thành công cho đơn hàng của bạn.'
                : 'Đơn hàng đang chờ xác nhận từ SePay. Bấm nút Làm mới ở góc phải để kiểm tra lại.'}
            </span>
          </div>
        )}

        {banner && (
          <div
            className={`bo-banner is-${banner.type}`}
            role="status"
          >
            {banner.type === 'ok' ? (
              <CheckCircle size={18} weight="fill" aria-hidden="true" />
            ) : (
              <WarningCircle size={18} weight="fill" aria-hidden="true" />
            )}
            <span className="bo-banner-text">{banner.text}</span>
            {banner.actionHref && banner.actionLabel && (
              <Link to={banner.actionHref} className="bo-banner-action">
                {banner.actionLabel}
              </Link>
            )}
            <button
              type="button"
              className="bo-banner-close"
              aria-label="Đóng thông báo"
              onClick={() => setBanner(null)}
            >
              <X size={15} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}

        {!session ? (
          <section className="bo-guest-card">
            <div className="bo-guest-icon" aria-hidden="true">
              <Package size={40} weight="duotone" />
            </div>
            <Heading level={2}>Đăng nhập để quản lý Đơn mua</Heading>
            <p>
              Theo dõi hành trình giao hàng trên bản đồ trực tiếp, kiểm tra ưu đãi Voucher, mua lại trong 1 chạm và gửi đánh giá xác thực AI.
            </p>
            <div className="bo-guest-actions">
              <Link
                to={`/login?redirect=${encodeURIComponent(
                  sepayReturn ? `/orders${location.search}` : '/orders',
                )}`}
                className="bo-btn-primary"
              >
                <SignIn size={17} weight="bold" aria-hidden="true" />
                <span>Đăng nhập ngay</span>
              </Link>
              <Link to="/" className="bo-btn-outline">
                Khám phá MIXI
              </Link>
            </div>
          </section>
        ) : (
          <div className="bo-shell">
            {/* Persistent Shopee/Tiki Left Account Sidebar */}
            <aside className="bo-sidebar" aria-label="Điều hướng tài khoản người mua">
              <div className="bo-profile-card">
                <div className="bo-profile-top">
                  <div className="bo-avatar">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={displayName} />
                    ) : (
                      <span>{getInitials(displayName)}</span>
                    )}
                  </div>
                  <div className="bo-profile-meta">
                    <strong>{displayName}</strong>
                    <Link to="/account?tab=profile" className="bo-edit-link">
                      <PencilSimple size={12} aria-hidden="true" />
                      <span>Sửa hồ sơ</span>
                    </Link>
                  </div>
                </div>

                <div className="bo-tier-box">
                  <div className="bo-tier-head">
                    <span className="bo-tier-name">
                      <Crown size={14} weight="fill" aria-hidden="true" />
                      <span>{memberTier.name}</span>
                    </span>
                    <span className="bo-tier-spend">
                      {formatVnd(orderStats.totalSpent)}
                    </span>
                  </div>
                  <div className="bo-tier-track" aria-hidden="true">
                    <span
                      className="bo-tier-fill"
                      style={{ width: `${Math.max(8, memberTier.progressPct)}%` }}
                    />
                  </div>
                  <p className="bo-tier-hint">
                    {memberTier.nextName
                      ? `Mua thêm ${formatVnd(memberTier.remainingVnd)} để lên ${memberTier.nextName}`
                      : 'Bạn đang ở hạng ưu đãi cao nhất tại MIXI.'}
                  </p>
                </div>
              </div>

              <nav className="bo-nav" aria-label="Danh mục tài khoản">
                <div className="bo-nav-group">
                  <span className="bo-nav-group-label">
                    <UserCircle size={16} weight="duotone" aria-hidden="true" />
                    <span>Tài khoản của tôi</span>
                  </span>
                  <div className="bo-nav-sublist">
                    <Link to="/account?tab=profile" className="bo-nav-subitem">
                      <span>Hồ sơ</span>
                    </Link>
                    <Link to="/account?tab=addresses" className="bo-nav-subitem">
                      <span>Địa chỉ giao hàng</span>
                      {(profile?.addresses.length ?? 0) > 0 && (
                        <small>{profile?.addresses.length}</small>
                      )}
                    </Link>
                    <Link to="/account?tab=security" className="bo-nav-subitem">
                      <span>Đổi mật khẩu</span>
                    </Link>
                  </div>
                </div>

                <Link to="/orders" className="bo-nav-item is-active" aria-current="page">
                  <Package size={17} weight="duotone" aria-hidden="true" />
                  <span>Đơn mua</span>
                  <small>{orders.length}</small>
                </Link>

                <Link to="/account?tab=vouchers" className="bo-nav-item">
                  <Ticket size={17} weight="duotone" aria-hidden="true" />
                  <span>Kho Voucher</span>
                </Link>

                <Link to="/account?tab=wishlist" className="bo-nav-item">
                  <Heart size={17} weight="duotone" aria-hidden="true" />
                  <span>Sản phẩm đã lưu</span>
                </Link>

                <Link to="/account?tab=notifications" className="bo-nav-item">
                  <Bell size={17} weight="duotone" aria-hidden="true" />
                  <span>Thông báo</span>
                </Link>

                <button
                  type="button"
                  className="bo-nav-logout"
                  onClick={handleLogout}
                >
                  <SignOut size={16} aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </nav>
            </aside>

            {/* Right Main Orders Workspace */}
            <div className="bo-main">
              {/* 4-Card Shopping Overview Strip */}
              <section className="bo-kpi-grid" aria-label="Tóm tắt đơn mua của bạn">
                <button
                  type="button"
                  className="bo-kpi-card"
                  onClick={() =>
                    selectFilter(
                      countsByTab.SHIPPING > 0
                        ? 'SHIPPING'
                        : countsByTab.CONFIRMED > 0
                          ? 'CONFIRMED'
                          : 'PENDING_CONFIRM',
                    )
                  }
                >
                  <div className="bo-kpi-head">
                    <span>Đơn đang xử lý</span>
                    <Truck size={16} weight="duotone" className="is-blue" aria-hidden="true" />
                  </div>
                  <strong>{orderStats.activeCount}</strong>
                  <small>
                    {countsByTab.SHIPPING > 0
                      ? `${countsByTab.SHIPPING} đơn đang trên đường giao`
                      : countsByTab.PENDING_CONFIRM > 0
                        ? `${countsByTab.PENDING_CONFIRM} đơn chờ shop xác nhận`
                        : 'Không có đơn chờ xử lý'}
                  </small>
                </button>

                <button
                  type="button"
                  className={`bo-kpi-card ${orderStats.actionNeededCount > 0 ? 'is-attention' : ''}`}
                  onClick={() =>
                    selectFilter(
                      countsByTab.AWAITING_PAYMENT > 0
                        ? 'AWAITING_PAYMENT'
                        : 'NEEDS_REVIEW',
                    )
                  }
                >
                  <div className="bo-kpi-head">
                    <span>Cần hành động</span>
                    <Clock size={16} weight="duotone" className="is-amber" aria-hidden="true" />
                  </div>
                  <strong>{orderStats.actionNeededCount}</strong>
                  <small>
                    {countsByTab.AWAITING_PAYMENT > 0
                      ? `${countsByTab.AWAITING_PAYMENT} chờ thanh toán`
                      : '0 chờ thanh toán'}
                    {' · '}
                    {countsByTab.NEEDS_REVIEW} chờ đánh giá
                  </small>
                </button>

                <div className="bo-kpi-card is-static">
                  <div className="bo-kpi-head">
                    <span>Tổng chi tiêu</span>
                    <ShoppingBag size={16} weight="duotone" className="is-indigo" aria-hidden="true" />
                  </div>
                  <strong>{formatVnd(orderStats.totalSpent)}</strong>
                  <small>Trên {orders.filter((o) => o.orderStatus !== 'CANCELLED').length} đơn hợp lệ</small>
                </div>

                <div className="bo-kpi-card is-static is-savings">
                  <div className="bo-kpi-head">
                    <span>Tiết kiệm từ Voucher</span>
                    <Ticket size={16} weight="duotone" className="is-emerald" aria-hidden="true" />
                  </div>
                  <strong>{formatVnd(orderStats.totalSaved)}</strong>
                  <small>
                    {orderStats.totalSaved > 0
                      ? 'Cộng dồn ưu đãi Shop & Sàn MIXI'
                      : 'Áp dụng mã tại giỏ hàng để giảm thêm'}
                  </small>
                </div>
              </section>

              {/* Status Tabs + Search & Sort Bar */}
              <section className="bo-filter-panel" aria-label="Bộ lọc đơn mua">
                <div className="bo-tabs" role="tablist" aria-label="Trạng thái đơn mua">
                  {FILTER_TABS.map(({ value, label }) => {
                    const active = filterTab === value;
                    const count = countsByTab[value];
                    return (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`bo-tab ${active ? 'is-active' : ''}`}
                        onClick={() => selectFilter(value)}
                      >
                        <span>{label}</span>
                        {count > 0 && <small>{count}</small>}
                      </button>
                    );
                  })}
                </div>

                <div className="bo-toolbar">
                  <label className="bo-search">
                    <MagnifyingGlass size={17} weight="bold" aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Tìm đơn mua"
                      value={query}
                      placeholder="Tìm theo mã đơn, tên sản phẩm hoặc gian hàng..."
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setDisplayLimit(ORDERS_PER_PAGE);
                      }}
                    />
                    {query && (
                      <button
                        type="button"
                        className="bo-search-clear"
                        aria-label="Xóa từ khóa tìm kiếm"
                        onClick={() => {
                          setQuery('');
                          setDisplayLimit(ORDERS_PER_PAGE);
                        }}
                      >
                        <X size={13} weight="bold" aria-hidden="true" />
                      </button>
                    )}
                  </label>

                  <div className="bo-toolbar-right">
                    <span className="bo-result-count" role="status">
                      {filteredOrders.length} đơn mua
                    </span>
                    <OrderSortDropdown value={sortMode} onChange={setSortMode} />
                  </div>
                </div>
              </section>

              {/* Order Cards List */}
              {loading && orders.length === 0 ? (
                <div className="bo-skeleton-list" role="status" aria-label="Đang tải đơn mua">
                  {[1, 2, 3].map((idx) => (
                    <div key={idx} className="bo-skeleton-card">
                      <span className="bo-sk-line is-head" />
                      <div className="bo-sk-row">
                        <span className="bo-sk-thumb" />
                        <div className="bo-sk-col">
                          <span className="bo-sk-line is-lg" />
                          <span className="bo-sk-line is-sm" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="bo-empty">
                  <Package size={38} weight="duotone" aria-hidden="true" />
                  <Heading level={2}>
                    {query.trim()
                      ? 'Không tìm thấy đơn hàng phù hợp'
                      : 'Chưa có đơn mua ở mục này'}
                  </Heading>
                  <p>
                    {query.trim()
                      ? 'Thử tìm bằng mã đơn khác hoặc xóa từ khóa lọc hiện tại.'
                      : 'Các đơn hàng mới nhất của bạn sẽ xuất hiện ngay tại đây.'}
                  </p>
                  {query.trim() || filterTab !== 'ALL' ? (
                    <button
                      type="button"
                      className="bo-btn-outline"
                      onClick={() => {
                        setQuery('');
                        setFilterTab('ALL');
                        setDisplayLimit(ORDERS_PER_PAGE);
                      }}
                    >
                      Xem tất cả đơn mua
                    </button>
                  ) : (
                    <Link to="/" className="bo-btn-primary">
                      Khám phá sản phẩm
                    </Link>
                  )}
                </div>
              ) : (
                <section
                  className="bo-orders-list"
                  aria-label="Danh sách đơn mua"
                  aria-busy={loading}
                >
                  {filteredOrders.slice(0, displayLimit).map((order) => {
                    const busy = busyOrderId === order.id;
                    const rebuyBusy = rebuyBusyId === order.id;
                    const requiresPayment = needsPayment(order);
                    const status = requiresPayment
                      ? { label: 'Chờ thanh toán', toneClass: 'is-unpaid' }
                      : ORDER_STATUS_META[order.orderStatus];
                    const step = STATUS_STEP_INDEX[order.orderStatus];
                    const hasMap = canRenderRouteMap(order);
                    const totalSavings = getTotalOrderSavings(order);
                    const shopPath = buildShopPath(order);
                    const official = isOfficialShop(order.shopName);
                    const distanceLabel =
                      Number.isFinite(order.distanceKm) && order.distanceKm > 0
                        ? `${order.distanceKm.toFixed(1).replace('.', ',')} km`
                        : '';
                    const etaLabel = formatDurationVi(order.durationMinutes);
                    const paymentLabel =
                      order.paymentMethod === 'COD'
                        ? 'Thanh toán khi nhận hàng (COD)'
                        : order.paymentStatus === 'PAID'
                          ? `Đã thanh toán · ${PAYMENT_METHOD_LABELS[order.paymentMethod]}`
                          : `Chưa thanh toán · ${PAYMENT_METHOD_LABELS[order.paymentMethod]}`;

                    return (
                      <article
                        key={order.id}
                        className="bo-card"
                        aria-label={`Đơn ${order.orderCode}`}
                      >
                        {/* Order Card Header */}
                        <header className="bo-card-head">
                          <div className="bo-card-shop-wrap">
                            <div className="bo-card-shop-line">
                              <Link to={shopPath} className="bo-shop-name">
                                <Storefront size={17} weight="duotone" aria-hidden="true" />
                                <span>{order.shopName}</span>
                              </Link>
                              {official && (
                                <span className="bo-mall-badge">
                                  <ShieldCheck size={11} weight="fill" aria-hidden="true" />
                                  <span>Chính Hãng</span>
                                </span>
                              )}
                              <Link to={shopPath} className="bo-shop-visit-btn">
                                Xem Shop
                              </Link>
                            </div>

                            <div className="bo-card-order-meta">
                              <button
                                type="button"
                                className="bo-code-copy"
                                title="Sao chép mã đơn hàng"
                                onClick={() => handleCopyCode(order.orderCode)}
                              >
                                <span>{order.orderCode}</span>
                                {copiedCode === order.orderCode ? (
                                  <Check size={12} weight="bold" aria-hidden="true" />
                                ) : (
                                  <Copy size={12} aria-hidden="true" />
                                )}
                              </button>
                              <span className="bo-meta-dot" aria-hidden="true">·</span>
                              <span>Đặt lúc {formatDateTime(order.createdAt)}</span>
                            </div>
                          </div>

                          <div className="bo-card-badges">
                            <span
                              className={`bo-pay-badge ${
                                order.paymentStatus === 'PAID'
                                  ? 'is-paid'
                                  : requiresPayment
                                    ? 'is-unpaid'
                                    : 'is-cod'
                              }`}
                            >
                              <CreditCard size={12} weight="duotone" aria-hidden="true" />
                              <span>{paymentLabel}</span>
                            </span>
                            <span className={`bo-status-pill ${status.toneClass}`}>
                              {status.label}
                            </span>
                          </div>
                        </header>

                        {/* Inline 4-Step Progress & Real Logistics Summary (Active / Completed Orders) */}
                        {!requiresPayment && order.orderStatus !== 'CANCELLED' && (
                          <div className="bo-progress-strip">
                            <ol className="bo-stepper" aria-label="Tiến trình đơn hàng">
                              {ORDER_STEPS.map((stage, index) => {
                                const done = index < step;
                                const current = index === step;
                                return (
                                  <li
                                    key={stage.key}
                                    className={`bo-step ${done ? 'is-done' : ''} ${current ? 'is-current' : ''}`}
                                    aria-current={current ? 'step' : undefined}
                                  >
                                    <span className="bo-step-node" aria-hidden="true">
                                      {done ? (
                                        <Check size={11} weight="bold" />
                                      ) : (
                                        index + 1
                                      )}
                                    </span>
                                    <span className="bo-step-label">{stage.label}</span>
                                  </li>
                                );
                              })}
                            </ol>

                            <div className="bo-logistics-chip">
                              {order.shippingChannel === 'EXPRESS_2H' ? (
                                <Lightning size={13} weight="fill" aria-hidden="true" />
                              ) : (
                                <Truck size={13} weight="duotone" aria-hidden="true" />
                              )}
                              <span>
                                {SHIPPING_CHANNEL_LABELS[order.shippingChannel] ?? 'Giao tiêu chuẩn'}
                                {distanceLabel ? ` · ${distanceLabel}` : ''}
                                {etaLabel ? ` (${etaLabel})` : ''}
                              </span>
                            </div>
                          </div>
                        )}

                        {order.orderStatus === 'CANCELLED' && (
                          <div className="bo-cancelled-strip">
                            <WarningCircle size={14} weight="fill" aria-hidden="true" />
                            <span>
                              Đơn đã hủy vào {formatDateTime(order.cancelledAt)} · Tồn kho đã được hoàn trả.
                            </span>
                          </div>
                        )}

                        {/* Product Items */}
                        <ul className="bo-items">
                          {order.items.map((item) => {
                            const review = reviewByOrderItemKey.get(
                              `${order.id}::${item.orderItemId}`,
                            );
                            const completed =
                              order.paymentMethod !== 'SEPAY_SANDBOX' &&
                              order.orderStatus === 'COMPLETED';
                            const canCreateReview =
                              completed && !review && !item.isReviewed;
                            const canEditReview =
                              completed && review?.editCount === 0;
                            const variant = Object.values(item.attributes ?? {}).join(' · ');
                            const hasStrike =
                              typeof item.originalUnitPrice === 'number' &&
                              item.originalUnitPrice > item.unitSellingPrice;

                            return (
                              <li key={item.orderItemId} className="bo-item">
                                <Link
                                  to={`/products/${encodeURIComponent(item.productId)}`}
                                  className="bo-item-thumb"
                                  aria-hidden="true"
                                  tabIndex={-1}
                                >
                                  {item.imageUrl ? (
                                    <img src={item.imageUrl} alt="" loading="lazy" />
                                  ) : (
                                    <Package size={26} weight="duotone" aria-hidden="true" />
                                  )}
                                </Link>

                                <div className="bo-item-info">
                                  <Link
                                    to={`/products/${encodeURIComponent(item.productId)}`}
                                    className="bo-item-name"
                                  >
                                    {item.productName}
                                  </Link>

                                  <div className="bo-item-tags">
                                    <span className="bo-variant-pill">
                                      {variant || item.skuCode}
                                    </span>
                                    <span className="bo-qty-pill">×{item.quantity}</span>
                                    {item.campaignBadge && (
                                      <span className="bo-campaign-pill">
                                        {item.campaignBadge}
                                      </span>
                                    )}
                                  </div>

                                  {review && (
                                    <details className="bo-review-inline">
                                      <summary>
                                        <Star size={13} weight="fill" aria-hidden="true" />
                                        <span>Đánh giá của bạn · {review.rating}/5 sao</span>
                                      </summary>
                                      <p>{review.content}</p>
                                      {review.aiSummary &&
                                        review.aiSummary.aspects.length > 0 && (
                                          <div className="review-aspect-chips">
                                            {review.aiSummary.aspects
                                              .slice(0, 4)
                                              .map((aspect) => (
                                                <span
                                                  key={aspect.aspect}
                                                  className={`aspect-chip is-${aspect.sentiment.toLowerCase()}`}
                                                >
                                                  {ASPECT_LABELS_VI[aspect.aspect] ??
                                                    aspect.aspect}
                                                </span>
                                              ))}
                                          </div>
                                        )}
                                    </details>
                                  )}
                                </div>

                                <div className="bo-item-price-col">
                                  <div className="bo-price-stack">
                                    {hasStrike && (
                                      <s>
                                        {formatVnd(
                                          (item.originalUnitPrice ?? 0) * item.quantity,
                                        )}
                                      </s>
                                    )}
                                    <strong>
                                      {formatVnd(item.unitSellingPrice * item.quantity)}
                                    </strong>
                                  </div>

                                  {(canCreateReview || canEditReview) && (
                                    <button
                                      type="button"
                                      className={
                                        canCreateReview
                                          ? 'bo-btn-review'
                                          : 'bo-btn-subtle'
                                      }
                                      onClick={() =>
                                        setReviewTarget({
                                          orderId: order.id,
                                          item,
                                          existingReview: review ?? null,
                                        })
                                      }
                                    >
                                      {canCreateReview ? (
                                        <Star size={14} weight="fill" aria-hidden="true" />
                                      ) : (
                                        <PencilSimple size={14} aria-hidden="true" />
                                      )}
                                      <span>
                                        {canCreateReview ? 'Đánh giá ngay' : 'Sửa đánh giá'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>

                        {/* Order Card Footer */}
                        <footer className="bo-card-foot">
                          <div className="bo-foot-left">
                            <button
                              type="button"
                              className="bo-detail-trigger"
                              onClick={() => openOrderDrawer(order.id, false)}
                            >
                              <Receipt size={15} weight="duotone" aria-hidden="true" />
                              <span>Chi tiết &amp; Hóa đơn</span>
                            </button>

                            {hasMap && (
                              <button
                                type="button"
                                className="bo-detail-trigger is-map"
                                onClick={() => openOrderDrawer(order.id, true)}
                              >
                                <MapTrifold size={15} weight="duotone" aria-hidden="true" />
                                <span>Xem lộ trình</span>
                              </button>
                            )}

                            {totalSavings > 0 && (
                              <span className="bo-savings-pill">
                                <Ticket size={13} weight="fill" aria-hidden="true" />
                                <span>Tiết kiệm {formatVnd(totalSavings)}</span>
                              </span>
                            )}
                          </div>

                          <div className="bo-foot-right">
                            <div className="bo-total-block">
                              <span>Thành tiền</span>
                              <strong>{formatVnd(order.grandTotal)}</strong>
                            </div>

                            <div className="bo-actions">
                              {requiresPayment &&
                                order.paymentMethod === 'SEPAY_SANDBOX' && (
                                  <Link
                                    className="bo-btn-primary"
                                    to={`/checkout?paymentSession=${encodeURIComponent(
                                      order.checkoutSessionId,
                                    )}`}
                                  >
                                    <CreditCard size={15} aria-hidden="true" />
                                    <span>Tiếp tục thanh toán</span>
                                  </Link>
                                )}

                              {requiresPayment &&
                                order.paymentMethod === 'VNPAY_SANDBOX' && (
                                  <button
                                    type="button"
                                    className="bo-btn-primary"
                                    disabled={busy}
                                    onClick={() => void handleRetryVnpay(order)}
                                  >
                                    <CreditCard size={15} aria-hidden="true" />
                                    <span>Thanh toán lại</span>
                                  </button>
                                )}

                              {order.orderStatus === 'SHIPPING' && !requiresPayment && (
                                <button
                                  type="button"
                                  className="bo-btn-primary"
                                  disabled={busy}
                                  onClick={() => void handleConfirmReceived(order)}
                                >
                                  <CheckCircle size={15} weight="fill" aria-hidden="true" />
                                  <span>Đã nhận hàng</span>
                                </button>
                              )}

                              {(order.orderStatus === 'COMPLETED' ||
                                order.orderStatus === 'CANCELLED') && (
                                <button
                                  type="button"
                                  className="bo-btn-primary-soft"
                                  disabled={rebuyBusy}
                                  onClick={() => void handleBuyAgain(order)}
                                >
                                  <ShoppingCart size={15} weight="bold" aria-hidden="true" />
                                  <span>
                                    {rebuyBusy ? 'Đang thêm...' : 'Mua lại vào giỏ'}
                                  </span>
                                </button>
                              )}

                              {order.orderStatus === 'PENDING_CONFIRM' && (
                                <button
                                  type="button"
                                  className="bo-btn-danger-ghost"
                                  disabled={busy}
                                  onClick={() => void handleCancelOrder(order)}
                                >
                                  Hủy đơn
                                </button>
                              )}
                            </div>
                          </div>
                        </footer>
                      </article>
                    );
                  })}

                  {displayLimit < filteredOrders.length && (
                    <button
                      type="button"
                      className="bo-load-more"
                      onClick={() =>
                        setDisplayLimit((previous) => previous + ORDERS_PER_PAGE)
                      }
                    >
                      Xem thêm đơn mua ({filteredOrders.length - displayLimit} đơn còn lại)
                    </button>
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Slide-over Order Detail & MapLibre Route Drawer */}
      {drawerOrder && (() => {
        const requiresPayment = needsPayment(drawerOrder);
        const status = requiresPayment
          ? { label: 'Chờ thanh toán', toneClass: 'is-unpaid' }
          : ORDER_STATUS_META[drawerOrder.orderStatus];
        const stepIdx = STATUS_STEP_INDEX[drawerOrder.orderStatus];
        const showMap = canRenderRouteMap(drawerOrder);
        const busy = busyOrderId === drawerOrder.id;
        const rebuyBusy = rebuyBusyId === drawerOrder.id;
        const shopSavings = drawerOrder.voucherDiscount ?? 0;
        const platformSavings = drawerOrder.platformVoucherDiscount ?? 0;

        const milestones: Array<{ label: string; time: string | null; reached: boolean }> = [
          {
            label: 'Đặt hàng thành công',
            time: drawerOrder.createdAt,
            reached: true,
          },
          {
            label: 'Gian hàng đã xác nhận',
            time: drawerOrder.confirmedAt,
            reached: stepIdx >= 1,
          },
          {
            label: 'Đơn vị vận chuyển đang giao',
            time: drawerOrder.shippedAt,
            reached: stepIdx >= 2,
          },
          {
            label: 'Giao hàng hoàn tất',
            time: drawerOrder.completedAt,
            reached: stepIdx >= 3,
          },
        ];

        return (
          <div
            className="bo-drawer-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOrderId(null);
            }}
          >
            <aside
              className="bo-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="bo-drawer-title"
            >
              <header className="bo-drawer-head">
                <div>
                  <div className="bo-drawer-code-row">
                    <h2 id="bo-drawer-title">Đơn {drawerOrder.orderCode}</h2>
                    <button
                      type="button"
                      className="bo-code-copy"
                      onClick={() => handleCopyCode(drawerOrder.orderCode)}
                    >
                      {copiedCode === drawerOrder.orderCode ? (
                        <>
                          <Check size={12} weight="bold" aria-hidden="true" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} aria-hidden="true" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="bo-drawer-sub">
                    <span className={`bo-status-pill ${status.toneClass}`}>
                      {status.label}
                    </span>
                    <span>· {drawerOrder.shopName}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="bo-drawer-close"
                  aria-label="Đóng chi tiết đơn hàng"
                  onClick={() => setDrawerOrderId(null)}
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </button>
              </header>

              <div className="bo-drawer-body">
                {/* Timeline */}
                <section className="bo-drawer-section">
                  <h3>Hành trình đơn hàng</h3>
                  {drawerOrder.orderStatus === 'CANCELLED' ? (
                    <div className="bo-cancelled-strip">
                      <WarningCircle size={15} weight="fill" aria-hidden="true" />
                      <span>
                        Đơn đã hủy vào {formatDateTime(drawerOrder.cancelledAt)}.
                      </span>
                    </div>
                  ) : (
                    <ol className="bo-timeline">
                      {milestones.map((m, i) => (
                        <li key={m.label} className={m.reached ? 'is-reached' : ''}>
                          <span className="bo-tl-dot" aria-hidden="true">
                            {m.reached ? <Check size={11} weight="bold" /> : i + 1}
                          </span>
                          <div className="bo-tl-copy">
                            <strong>{m.label}</strong>
                            <span>{m.time ? formatDateTime(m.time) : 'Đang cập nhật'}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                {/* MapLibre Shipping Route */}
                {showMap && (
                  <section className="bo-drawer-section" ref={mapSectionRef}>
                    <div className="bo-drawer-section-head">
                      <h3>Bản đồ lộ trình giao hàng</h3>
                      <span className="bo-logistics-chip">
                        <Truck size={13} weight="duotone" aria-hidden="true" />
                        <span>
                          {SHIPPING_CHANNEL_LABELS[drawerOrder.shippingChannel]}
                          {drawerOrder.distanceKm > 0
                            ? ` · ${drawerOrder.distanceKm.toFixed(1).replace('.', ',')} km`
                            : ''}
                          {drawerOrder.durationMinutes > 0
                            ? ` (${formatDurationVi(drawerOrder.durationMinutes)})`
                            : ''}
                        </span>
                      </span>
                    </div>
                    <div className="bo-drawer-map">
                      <Suspense
                        fallback={
                          <div className="bo-map-loading" role="status">
                            Đang tải bản đồ lộ trình...
                          </div>
                        }
                      >
                        <OrderRouteMap order={drawerOrder} />
                      </Suspense>
                    </div>
                  </section>
                )}

                {/* Shipping & Pickup Address */}
                <section className="bo-drawer-section">
                  <h3>Địa chỉ nhận hàng</h3>
                  <div className="bo-address-box">
                    <MapPin size={17} weight="duotone" aria-hidden="true" />
                    <div>
                      <strong>
                        {drawerOrder.shippingAddress.fullName} ·{' '}
                        {drawerOrder.shippingAddress.phone}
                      </strong>
                      <p>
                        {drawerOrder.shippingAddress.addressLine}
                        {drawerOrder.shippingAddress.province
                          ? `, ${drawerOrder.shippingAddress.province}`
                          : ''}
                      </p>
                      {drawerOrder.pickupAddress?.province && (
                        <small>
                          Gửi từ kho: {drawerOrder.pickupAddress.province}
                        </small>
                      )}
                    </div>
                  </div>
                </section>

                {/* Items List */}
                <section className="bo-drawer-section">
                  <h3>Sản phẩm ({drawerOrder.items.length})</h3>
                  <ul className="bo-drawer-items">
                    {drawerOrder.items.map((item) => {
                      const variant = Object.values(item.attributes ?? {}).join(' · ');
                      return (
                        <li key={item.orderItemId} className="bo-drawer-item">
                          <div className="bo-drawer-thumb">
                            {item.imageUrl ? (
                              <img src={item.imageUrl} alt="" />
                            ) : (
                              <Package size={20} aria-hidden="true" />
                            )}
                          </div>
                          <div className="bo-drawer-item-meta">
                            <Link to={`/products/${encodeURIComponent(item.productId)}`}>
                              {item.productName}
                            </Link>
                            <span>
                              {variant || item.skuCode} · ×{item.quantity}
                            </span>
                          </div>
                          <strong>
                            {formatVnd(item.unitSellingPrice * item.quantity)}
                          </strong>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {/* Full Invoice Breakdown */}
                <section className="bo-drawer-section">
                  <h3>Chi tiết thanh toán</h3>
                  <dl className="bo-invoice">
                    <div>
                      <dt>Tiền hàng</dt>
                      <dd>{formatVnd(drawerOrder.goodsSubtotal)}</dd>
                    </div>
                    <div>
                      <dt>Phí vận chuyển</dt>
                      <dd>
                        {drawerOrder.shippingFee > 0
                          ? formatVnd(drawerOrder.shippingFee)
                          : 'Miễn phí'}
                      </dd>
                    </div>
                    {shopSavings > 0 && (
                      <div className="is-discount">
                        <dt>
                          Voucher Shop
                          {drawerOrder.voucherCode ? ` (${drawerOrder.voucherCode})` : ''}
                        </dt>
                        <dd>−{formatVnd(shopSavings)}</dd>
                      </div>
                    )}
                    {platformSavings > 0 && (
                      <div className="is-discount">
                        <dt>
                          Voucher Sàn MIXI
                          {drawerOrder.platformVoucherCode
                            ? ` (${drawerOrder.platformVoucherCode})`
                            : ''}
                        </dt>
                        <dd>−{formatVnd(platformSavings)}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Phương thức</dt>
                      <dd>
                        {PAYMENT_METHOD_LABELS[drawerOrder.paymentMethod]} (
                        {drawerOrder.paymentStatus === 'PAID'
                          ? 'Đã thanh toán'
                          : drawerOrder.paymentMethod === 'COD'
                            ? 'Trả khi nhận'
                            : 'Chưa thanh toán'}
                        )
                      </dd>
                    </div>
                    <div className="is-total">
                      <dt>Tổng thanh toán</dt>
                      <dd>{formatVnd(drawerOrder.grandTotal)}</dd>
                    </div>
                  </dl>
                </section>
              </div>

              <footer className="bo-drawer-foot">
                <button
                  type="button"
                  className="bo-btn-primary-soft"
                  disabled={rebuyBusy}
                  onClick={() => void handleBuyAgain(drawerOrder)}
                >
                  <ShoppingCart size={15} weight="bold" aria-hidden="true" />
                  <span>{rebuyBusy ? 'Đang thêm...' : 'Mua lại vào giỏ'}</span>
                </button>

                {drawerOrder.orderStatus === 'SHIPPING' && !requiresPayment && (
                  <button
                    type="button"
                    className="bo-btn-primary"
                    disabled={busy}
                    onClick={() => void handleConfirmReceived(drawerOrder)}
                  >
                    <CheckCircle size={15} weight="fill" aria-hidden="true" />
                    <span>Đã nhận hàng</span>
                  </button>
                )}

                {requiresPayment && drawerOrder.paymentMethod === 'VNPAY_SANDBOX' && (
                  <button
                    type="button"
                    className="bo-btn-primary"
                    disabled={busy}
                    onClick={() => void handleRetryVnpay(drawerOrder)}
                  >
                    <CreditCard size={15} aria-hidden="true" />
                    <span>Thanh toán lại</span>
                  </button>
                )}

                {drawerOrder.orderStatus === 'PENDING_CONFIRM' && (
                  <button
                    type="button"
                    className="bo-btn-danger-ghost"
                    disabled={busy}
                    onClick={() => void handleCancelOrder(drawerOrder)}
                  >
                    Hủy đơn
                  </button>
                )}
              </footer>
            </aside>
          </div>
        );
      })()}

      {/* Retry VNPay Sandbox Modal (D-021: Reuses checkoutSessionId, zero duplicate orders) */}
      {retrySessionInfo && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRetrySessionInfo(null);
          }}
        >
          <div
            className="review-form-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="orders-payment-title"
          >
            <div className="review-modal-head">
              <h2 id="orders-payment-title">Thanh toán lại qua VNPay</h2>
            </div>

            <div className="vnpay-sandbox-box">
              <p className="bo-vnpay-meta">
                Mã giao dịch mới:{' '}
                <code className="sku-mono">{retrySessionInfo.vnpTxnRef}</code> · Số
                tiền thanh toán:{' '}
                <strong>{formatVnd(retrySessionInfo.totalPayableAmount)}</strong>
              </p>
              <div className="vnpay-action-row">
                <a
                  href={retrySessionInfo.paymentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline"
                >
                  <ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
                  <span>Mở cổng thanh toán VNPay</span>
                </a>
                <button
                  type="button"
                  className="btn-vnpay-ok"
                  disabled={retrySimBusy}
                  onClick={() => void handleSimulateRetryOutcome('SUCCESS')}
                >
                  <CheckCircle size={16} weight="fill" aria-hidden="true" />
                  <span>Xác nhận Thanh toán Thành công</span>
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  disabled={retrySimBusy}
                  onClick={() => void handleSimulateRetryOutcome('FAILED')}
                >
                  <span>Giả lập Hủy (24 · Tiếp tục giữ UNPAID)</span>
                </button>
              </div>
            </div>

            <div className="review-modal-actions">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setRetrySessionInfo(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Write / Edit Review Modal (BR-OR-02 / BR-OR-04) */}
      {session && reviewTarget && (
        <ReviewFormModal
          open={Boolean(reviewTarget)}
          token={session.accessToken}
          orderId={reviewTarget.orderId}
          item={reviewTarget.item}
          existingReview={reviewTarget.existingReview}
          onClose={() => setReviewTarget(null)}
          onSaved={handleReviewSaved}
        />
      )}

      <BuyerAuthModal
        open={authModalOpen}
        showDemoLogin={false}
        reason="Đăng nhập tài khoản Người mua để quản lý đơn hàng và viết đánh giá xác thực."
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(s) => {
          setSession(s);
          setAuthModalOpen(false);
        }}
      />
    </div>
  );
}
