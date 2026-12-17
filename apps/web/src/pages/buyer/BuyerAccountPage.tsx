import { Heading } from '@astryxdesign/core/Heading';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Camera,
  Check,
  CheckCircle,
  Copy,
  CreditCard,
  Crown,
  Eye,
  EyeSlash,
  Heart,
  House,
  Key,
  LockSimple,
  MagnifyingGlass,
  MapPin,
  Package,
  PencilSimple,
  Plus,
  ShieldCheck,
  ShoppingCart,
  SignIn,
  SignOut,
  Sparkle,
  Star,
  Storefront,
  Ticket,
  Trash,
  Truck,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BuyerAuthModal } from '../../components/BuyerAuthModal';
import { ASPECT_LABELS_VI } from '../../components/ProductTrustRadarCard';
import { ZendoLogo } from '../../components/ZendoLogo';
import {
  buildShopPath,
  fetchPublicCatalog,
  fetchPublicShops,
  formatVnd,
  getProductImageUrl,
  PublicProductDto,
  PublicShopDto,
  PublicShopVoucherDto,
} from '../../services/catalogApi';
import {
  addMyAddress,
  AddressLabelType,
  autocompletePlaces,
  BuyerAuthSession,
  BuyerGender,
  BuyerOrderDto,
  BuyerProfileDto,
  BuyerReviewDto,
  BuyerSavedAddressDto,
  changeMyPassword,
  deleteMyAddress,
  DEMO_LOCATION_PRESETS,
  fetchCart,
  fetchMyOrders,
  fetchMyProfile,
  fetchMyReviews,
  geocodePlace,
  loadBuyerSession,
  loadCollectedShopVouchers,
  OrderStatus,
  PlacePredictionDto,
  saveBuyerSession,
  saveCollectedShopVoucher,
  updateMyAddress,
  updateMyProfile,
  VN_PROVINCE_OPTIONS,
} from '../../services/orderApi';
import '../../styles/buyer-account.css';

type AccountTab =
  | 'profile'
  | 'addresses'
  | 'security'
  | 'orders'
  | 'vouchers'
  | 'wishlist'
  | 'notifications';

const VALID_TABS: AccountTab[] = [
  'profile',
  'addresses',
  'security',
  'orders',
  'vouchers',
  'wishlist',
  'notifications',
];

const FAVORITES_KEY = 'dacn2_buyer_favorites_v1';
const SAVED_VOUCHERS_KEY = 'dacn2_saved_vouchers_v1';
const READ_NOTIFS_KEY = 'dacn2_account_read_notifs_v1';

interface ShopVoucherCardEntry {
  key: string;
  shopId: string;
  shopName: string;
  shopSlug?: string | null;
  shopLogo?: string | null;
  voucher: PublicShopVoucherDto;
}

interface AccountNotificationItem {
  id: string;
  category: 'ORDER' | 'PROMO' | 'TRUST';
  title: string;
  body: string;
  timestamp: string;
  actionHref: string;
  actionLabel: string;
}

const ORDER_STATUS_VI: Record<OrderStatus, { label: string; tone: string }> = {
  PENDING_CONFIRM: { label: 'Chờ xác nhận', tone: 'is-amber' },
  CONFIRMED: { label: 'Đang chuẩn bị', tone: 'is-indigo' },
  SHIPPING: { label: 'Đang giao hàng', tone: 'is-indigo' },
  COMPLETED: { label: 'Đã giao', tone: 'is-emerald' },
  CANCELLED: { label: 'Đã hủy', tone: 'is-muted' },
};

function readStringArray(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(3, local.length - visible.length))}@${domain}`;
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
    return { name: 'Bạch Kim Atelier', nextName: null, progressPct: 100, remainingVnd: 0 };
  }
  if (totalSpentVnd >= 2_000_000) {
    const pct = Math.min(99, Math.round(((totalSpentVnd - 2_000_000) / 3_000_000) * 100));
    return {
      name: 'Thành viên Vàng',
      nextName: 'Bạch Kim Atelier',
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

function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatDateVi(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function syncDefaultAddressToCheckoutSession(
  userId: string,
  addresses: BuyerSavedAddressDto[],
) {
  const def = addresses.find((a) => a.isDefault) ?? addresses[0];
  if (!def) return;
  try {
    window.sessionStorage.setItem(
      `dacn2-checkout-address:${userId}`,
      JSON.stringify({
        name: def.recipientName,
        phone: def.phone,
        line: def.addressLine,
        province: def.province,
        coords:
          typeof def.lat === 'number' && typeof def.lng === 'number'
            ? { lat: def.lat, lng: def.lng }
            : null,
      }),
    );
  } catch {
    // Ignore storage error
  }
}

export function BuyerAccountPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') as AccountTab | null;
  const activeTab: AccountTab =
    rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'profile';

  const setTab = (next: AccountTab) => {
    setSearchParams(next === 'profile' ? {} : { tab: next }, { replace: true });
  };

  const [session, setSession] = useState<BuyerAuthSession | null>(() =>
    loadBuyerSession(),
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [profile, setProfile] = useState<BuyerProfileDto | null>(null);
  const [orders, setOrders] = useState<BuyerOrderDto[]>([]);
  const [reviews, setReviews] = useState<BuyerReviewDto[]>([]);
  const [shops, setShops] = useState<PublicShopDto[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<PublicProductDto[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [loading, setLoading] = useState(Boolean(session));

  // Local buyer collections
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStringArray(FAVORITES_KEY),
  );
  const [savedVoucherKeys, setSavedVoucherKeys] = useState<string[]>(() => {
    const raw = readStringArray(SAVED_VOUCHERS_KEY);
    const collected = loadCollectedShopVouchers();
    const merged = new Set(raw);
    for (const [sId, code] of Object.entries(collected)) {
      merged.add(`${sId}:${code}`);
    }
    return Array.from(merged);
  });
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() =>
    readStringArray(READ_NOTIFS_KEY),
  );

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<BuyerGender | ''>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [revealEmail, setRevealEmail] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Address modal state
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddressIdx, setEditingAddressIdx] = useState<number | null>(null);
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrProvince, setAddrProvince] = useState('Đà Nẵng');
  const [addrLine, setAddrLine] = useState('');
  const [addrLabel, setAddrLabel] = useState<AddressLabelType>('HOME');
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addrCoords, setAddrCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [placeQuery, setPlaceQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePredictionDto[]>([]);
  const [savingAddress, setSavingAddress] = useState(false);
  const [busyAddrIdx, setBusyAddrIdx] = useState<number | null>(null);

  // Sub-filters
  const [voucherFilter, setVoucherFilter] = useState<'ALL' | 'SAVED'>('ALL');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [notifFilter, setNotifFilter] = useState<'ALL' | 'ORDER' | 'PROMO'>('ALL');
  const [orderQuickFilter, setOrderQuickFilter] = useState<
    'ALL' | OrderStatus | 'UNPAID' | 'NEEDS_REVIEW'
  >('ALL');

  // Hydrate all account data when logged in
  const loadAccountData = useCallback(async (activeSession: BuyerAuthSession) => {
    setLoading(true);
    try {
      const [meRes, ordersRes, reviewsRes, shopsRes, catalogRes, cartRes] =
        await Promise.all([
          fetchMyProfile(activeSession.accessToken).catch(() => null),
          fetchMyOrders(activeSession.accessToken).catch(() => []),
          fetchMyReviews(activeSession.accessToken).catch(() => []),
          fetchPublicShops().catch(() => []),
          fetchPublicCatalog({}).catch(() => ({ products: [], source: 'fallback' as const })),
          fetchCart(activeSession.accessToken).catch(() => null),
        ]);

      if (meRes) {
        setProfile(meRes);
        setFullName(meRes.fullName);
        setPhone(meRes.phone ?? '');
        setGender(meRes.gender ?? '');
        setDateOfBirth(meRes.dateOfBirth ?? '');
        setAvatarUrl(meRes.avatarUrl ?? null);
        syncDefaultAddressToCheckoutSession(meRes.id, meRes.addresses);
      } else {
        setFullName(activeSession.user.fullName);
      }

      setOrders(ordersRes);
      setReviews(reviewsRes);
      setShops(shopsRes);
      setCatalogProducts(catalogRes.products);
      setCartCount(cartRes?.totalItems ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      void loadAccountData(session);
    } else {
      setProfile(null);
      setOrders([]);
      setReviews([]);
      setLoading(false);
    }
  }, [session, loadAccountData]);

  // Goong Map autocomplete inside Address modal
  useEffect(() => {
    if (!addressModalOpen) return;
    const trimmed = placeQuery.trim();
    if (trimmed.length < 2) {
      setPredictions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void autocompletePlaces(trimmed)
        .then((res) => setPredictions(res.predictions))
        .catch(() => setPredictions([]));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [addressModalOpen, placeQuery]);

  // Derived metrics
  const totalSpentVnd = useMemo(
    () =>
      orders
        .filter((o) => o.orderStatus !== 'CANCELLED')
        .reduce((sum, o) => sum + (o.grandTotal ?? 0), 0),
    [orders],
  );
  const memberTier = useMemo(
    () => computeMemberTier(totalSpentVnd),
    [totalSpentVnd],
  );

  const orderCounts = useMemo(() => {
    const unpaid = orders.filter(
      (o) =>
        o.paymentMethod !== 'COD' &&
        o.paymentStatus === 'UNPAID' &&
        o.orderStatus !== 'CANCELLED',
    ).length;
    const pending = orders.filter((o) => o.orderStatus === 'PENDING_CONFIRM').length;
    const confirmed = orders.filter((o) => o.orderStatus === 'CONFIRMED').length;
    const shipping = orders.filter((o) => o.orderStatus === 'SHIPPING').length;
    const needsReview = orders.filter(
      (o) =>
        o.orderStatus === 'COMPLETED' &&
        o.items.some((item) => !item.isReviewed),
    ).length;
    return { unpaid, pending, confirmed, shipping, needsReview };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderQuickFilter === 'ALL') return true;
      if (orderQuickFilter === 'UNPAID') {
        return (
          o.paymentMethod !== 'COD' &&
          o.paymentStatus === 'UNPAID' &&
          o.orderStatus !== 'CANCELLED'
        );
      }
      if (orderQuickFilter === 'NEEDS_REVIEW') {
        return (
          o.orderStatus === 'COMPLETED' &&
          o.items.some((item) => !item.isReviewed)
        );
      }
      return o.orderStatus === orderQuickFilter;
    });
  }, [orders, orderQuickFilter]);

  const allShopVouchers = useMemo<ShopVoucherCardEntry[]>(() => {
    const list: ShopVoucherCardEntry[] = [];
    for (const shop of shops) {
      for (const v of shop.vouchers ?? []) {
        if (!v.isActive) continue;
        list.push({
          key: `${shop.shopId}:${v.code}`,
          shopId: shop.shopId,
          shopName: shop.shopName,
          shopSlug: shop.shopSlug,
          shopLogo: shop.logoUrl,
          voucher: v,
        });
      }
    }
    return list;
  }, [shops]);

  const savedVoucherCount = useMemo(() => {
    const set = new Set(savedVoucherKeys);
    return allShopVouchers.filter(
      (entry) => set.has(entry.key) || set.has(entry.voucher.code),
    ).length;
  }, [allShopVouchers, savedVoucherKeys]);

  const visibleVouchers = useMemo(() => {
    if (voucherFilter === 'SAVED') {
      const set = new Set(savedVoucherKeys);
      return allShopVouchers.filter(
        (entry) => set.has(entry.key) || set.has(entry.voucher.code),
      );
    }
    return allShopVouchers;
  }, [allShopVouchers, voucherFilter, savedVoucherKeys]);

  const wishlistProducts = useMemo(() => {
    const idSet = new Set(favoriteIds);
    return catalogProducts.filter((p) => idSet.has(p.id));
  }, [catalogProducts, favoriteIds]);

  const notifications = useMemo<AccountNotificationItem[]>(() => {
    const list: AccountNotificationItem[] = [];
    for (const order of orders.slice(0, 8)) {
      if (order.orderStatus === 'SHIPPING') {
        list.push({
          id: `order-ship-${order.id}`,
          category: 'ORDER',
          title: `Đơn hàng #${order.orderCode} đang trên đường giao`,
          body: `${order.shopName} đã bàn giao vận chuyển (${order.distanceKm.toFixed(1)} km). Bạn có thể mở bản đồ theo dõi lộ trình.`,
          timestamp: order.shippedAt ?? order.createdAt,
          actionHref: '/orders',
          actionLabel: 'Xem vận đơn',
        });
      } else if (
        order.orderStatus === 'COMPLETED' &&
        order.items.some((it) => !it.isReviewed)
      ) {
        list.push({
          id: `order-rev-${order.id}`,
          category: 'ORDER',
          title: `Đơn hàng #${order.orderCode} đã giao — Đánh giá ngay`,
          body: `Chia sẻ trải nghiệm thật về ${order.items[0]?.productName ?? 'sản phẩm'} để tích lũy điểm uy tín và giúp cộng đồng mua sắm dễ chọn hơn.`,
          timestamp: order.completedAt ?? order.createdAt,
          actionHref: '/orders',
          actionLabel: 'Viết đánh giá',
        });
      } else if (order.orderStatus === 'PENDING_CONFIRM') {
        list.push({
          id: `order-pend-${order.id}`,
          category: 'ORDER',
          title: `Đã tiếp nhận đơn hàng #${order.orderCode}`,
          body: `${order.shopName} đang kiểm tra tồn kho và chuẩn bị xác nhận đơn ${formatVnd(order.grandTotal)}.`,
          timestamp: order.createdAt,
          actionHref: '/orders',
          actionLabel: 'Theo dõi đơn',
        });
      }
    }

    for (const rev of reviews.slice(0, 3)) {
      if (rev.aiSummary?.status === 'COMPLETED') {
        list.push({
          id: `rev-ai-${rev.id}`,
          category: 'TRUST',
          title: 'Đánh giá của bạn đã được xác nhận',
          body: `Độ tin cậy ${Math.round((rev.aiSummary.credibilityWeight ?? 1) * 100)}% · Ghi nhận ${rev.aiSummary.aspects.length} khía cạnh trải nghiệm thật.`,
          timestamp: rev.updatedAt ?? rev.createdAt ?? new Date().toISOString(),
          actionHref: `/products/${encodeURIComponent(rev.productId)}`,
          actionLabel: 'Xem sản phẩm',
        });
      }
    }

    for (const entry of allShopVouchers.slice(0, 3)) {
      list.push({
        id: `promo-${entry.key}`,
        category: 'PROMO',
        title: `${entry.shopName} mở mã ${entry.voucher.code}`,
        body: `${entry.voucher.title} — áp dụng đơn từ ${formatVnd(entry.voucher.minOrderValue)}.`,
        timestamp: new Date().toISOString(),
        actionHref: buildShopPath({
          shopId: entry.shopId,
          shopName: entry.shopName,
          shopSlug: entry.shopSlug,
        }),
        actionLabel: 'Ghé gian hàng',
      });
    }

    return list;
  }, [orders, reviews, allShopVouchers]);

  const unreadNotifCount = useMemo(() => {
    const readSet = new Set(readNotifIds);
    return notifications.filter((n) => !readSet.has(n.id)).length;
  }, [notifications, readNotifIds]);

  const visibleNotifications = useMemo(() => {
    if (notifFilter === 'ALL') return notifications;
    if (notifFilter === 'ORDER') {
      return notifications.filter((n) => n.category === 'ORDER' || n.category === 'TRUST');
    }
    return notifications.filter((n) => n.category === 'PROMO');
  }, [notifications, notifFilter]);

  // Handlers
  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('err', 'Vui lòng chọn ảnh nhỏ hơn 2MB.');
      return;
    }
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      setAvatarUrl(dataUrl);
      showToast('ok', 'Đã chọn ảnh đại diện mới — bấm "Lưu thay đổi" để cập nhật.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không xử lý được ảnh.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSavingProfile(true);
    try {
      const updated = await updateMyProfile(session.accessToken, {
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        gender: gender || null,
        dateOfBirth: dateOfBirth || null,
        avatarUrl,
      });
      setProfile(updated);
      const nextSession: BuyerAuthSession = {
        ...session,
        user: { ...session.user, fullName: updated.fullName },
      };
      saveBuyerSession(nextSession);
      setSession(nextSession);
      showToast('ok', 'Đã lưu hồ sơ tài khoản thành công.');
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Chưa lưu được hồ sơ.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (newPassword.length < 6) {
      showToast('err', 'Mật khẩu mới phải từ 6 ký tự trở lên.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('err', 'Xác nhận mật khẩu mới không trùng khớp.');
      return;
    }
    setChangingPassword(true);
    try {
      const res = await changeMyPassword(session.accessToken, {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('ok', res.message || 'Đổi mật khẩu thành công.');
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Không thể đổi mật khẩu.',
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const openAddAddressModal = () => {
    setEditingAddressIdx(null);
    setAddrRecipient(profile?.fullName ?? session?.user.fullName ?? '');
    setAddrPhone(profile?.phone ?? '');
    setAddrProvince('Đà Nẵng');
    setAddrLine('');
    setAddrLabel('HOME');
    setAddrIsDefault((profile?.addresses.length ?? 0) === 0);
    setAddrCoords(null);
    setPlaceQuery('');
    setPredictions([]);
    setAddressModalOpen(true);
  };

  const openEditAddressModal = (addr: BuyerSavedAddressDto, idx: number) => {
    setEditingAddressIdx(idx);
    setAddrRecipient(addr.recipientName);
    setAddrPhone(addr.phone);
    setAddrProvince(addr.province || 'Đà Nẵng');
    setAddrLine(addr.addressLine);
    setAddrLabel(addr.label || 'HOME');
    setAddrIsDefault(addr.isDefault);
    setAddrCoords(
      typeof addr.lat === 'number' && typeof addr.lng === 'number'
        ? { lat: addr.lat, lng: addr.lng }
        : null,
    );
    setPlaceQuery('');
    setPredictions([]);
    setAddressModalOpen(true);
  };

  const handlePickPrediction = async (pred: PlacePredictionDto) => {
    setPlaceQuery(pred.description);
    setPredictions([]);
    try {
      const geo = await geocodePlace({ placeId: pred.placeId });
      setAddrLine(geo.addressLine || pred.description);
      if (geo.province) setAddrProvince(geo.province);
      setAddrCoords({ lat: geo.lat, lng: geo.lng });
    } catch {
      setAddrLine(pred.description);
      if (pred.province) setAddrProvince(pred.province);
    }
  };

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSavingAddress(true);
    try {
      const payload = {
        recipientName: addrRecipient.trim(),
        phone: addrPhone.trim(),
        province: addrProvince.trim(),
        streetAddress: addrLine.trim(),
        addressLine: addrLine.trim(),
        lat: addrCoords?.lat ?? null,
        lng: addrCoords?.lng ?? null,
        label: addrLabel,
        isDefault: addrIsDefault,
      };
      const updated =
        editingAddressIdx === null
          ? await addMyAddress(session.accessToken, payload)
          : await updateMyAddress(session.accessToken, editingAddressIdx, payload);
      setProfile(updated);
      syncDefaultAddressToCheckoutSession(updated.id, updated.addresses);
      setAddressModalOpen(false);
      showToast(
        'ok',
        editingAddressIdx === null
          ? 'Đã thêm địa chỉ giao hàng mới.'
          : 'Đã cập nhật địa chỉ giao hàng.',
      );
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Chưa lưu được địa chỉ.',
      );
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (idx: number) => {
    if (!session) return;
    setBusyAddrIdx(idx);
    try {
      const updated = await updateMyAddress(session.accessToken, idx, {
        isDefault: true,
      });
      setProfile(updated);
      syncDefaultAddressToCheckoutSession(updated.id, updated.addresses);
      showToast('ok', 'Đã đặt làm địa chỉ mặc định khi thanh toán.');
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Không thể đổi địa chỉ mặc định.',
      );
    } finally {
      setBusyAddrIdx(null);
    }
  };

  const handleDeleteAddress = async (idx: number) => {
    if (!session) return;
    setBusyAddrIdx(idx);
    try {
      const updated = await deleteMyAddress(session.accessToken, idx);
      setProfile(updated);
      syncDefaultAddressToCheckoutSession(updated.id, updated.addresses);
      showToast('ok', 'Đã xóa địa chỉ khỏi sổ.');
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Không thể xóa địa chỉ.',
      );
    } finally {
      setBusyAddrIdx(null);
    }
  };

  const handleToggleSaveVoucher = (entry: ShopVoucherCardEntry) => {
    setSavedVoucherKeys((prev) => {
      const exists = prev.includes(entry.key) || prev.includes(entry.voucher.code);
      const next = exists
        ? prev.filter((k) => k !== entry.key && k !== entry.voucher.code)
        : [...prev, entry.key];
      try {
        window.localStorage.setItem(SAVED_VOUCHERS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      if (!exists) {
        saveCollectedShopVoucher(entry.shopId, entry.voucher.code);
      }
      return next;
    });
  };

  const handleCopyVoucher = (code: string) => {
    void navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    showToast('ok', `Đã sao chép mã ${code} — dán vào bước Thanh toán để giảm giá.`);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleRemoveFavorite = (productId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.filter((id) => id !== productId);
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleMarkAllNotifsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadNotifIds(allIds);
    try {
      window.localStorage.setItem(READ_NOTIFS_KEY, JSON.stringify(allIds));
    } catch {
      // Ignore
    }
  };

  const handleLogout = () => {
    saveBuyerSession(null);
    setSession(null);
    navigate('/');
  };

  const passwordStrength = useMemo(() => {
    if (!newPassword) return null;
    let score = 0;
    if (newPassword.length >= 6) score += 1;
    if (newPassword.length >= 10) score += 1;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 1;
    if (/\d/.test(newPassword) && /[^A-Za-z0-9]/.test(newPassword)) score += 1;
    if (score <= 1) return { label: 'Yếu', cls: 'is-weak' };
    if (score <= 2) return { label: 'Trung bình', cls: 'is-mid' };
    return { label: 'Mạnh', cls: 'is-strong' };
  }, [newPassword]);

  const displayName = profile?.fullName ?? session?.user.fullName ?? 'Người mua';
  const displayEmail = profile?.email ?? session?.user.email ?? '';

  return (
    <div className="account-page">
      <header className="account-header">
        <div className="account-wrap account-header-inner">
          <Link className="account-brand" to="/" aria-label="Zendo, trang chủ">
            <ZendoLogo size="md" />
          </Link>
          <Heading level={1} className="account-header-title">
            Tài khoản của tôi
          </Heading>
          <div className="account-header-links">
            <Link className="account-header-cart" to="/cart">
              <ShoppingCart size={18} aria-hidden="true" />
              <span>Giỏ hàng</span>
              {cartCount > 0 && <small>{cartCount}</small>}
            </Link>
            <Link className="account-header-back" to="/">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Tiếp tục mua sắm</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="account-wrap account-main">
        {toast && (
          <div
            className={`account-toast ${toast.type === 'err' ? 'is-err' : 'is-ok'}`}
            role="status"
          >
            {toast.type === 'ok' ? (
              <CheckCircle size={17} weight="fill" aria-hidden="true" />
            ) : (
              <X size={17} weight="bold" aria-hidden="true" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {!session ? (
          <section className="account-guest-card">
            <div className="account-guest-icon" aria-hidden="true">
              <UserCircle size={44} weight="duotone" />
            </div>
            <Heading level={2}>Đăng nhập để quản lý Tài khoản của bạn</Heading>
            <p>
              Xem hồ sơ cá nhân, quản lý sổ địa chỉ giao hàng mặc định, theo dõi đơn mua, lưu kho Voucher và đồng bộ sản phẩm yêu thích trên toàn sàn Zendo.
            </p>
            <div className="account-guest-actions">
              <Link
                to={`/login?redirect=${encodeURIComponent('/account')}`}
                className="account-btn-primary"
              >
                <SignIn size={17} weight="bold" aria-hidden="true" />
                <span>Đăng nhập / Đăng ký</span>
              </Link>
              <Link className="account-btn-ghost" to="/">
                Quay lại mua sắm
              </Link>
            </div>
          </section>
        ) : (
          <div className="account-shell">
            {/* Persistent Shopee-Style Account Sidebar */}
            <aside className="account-sidebar" aria-label="Điều hướng tài khoản">
              <div className="account-identity-card">
                <div className="account-identity-top">
                  <div className="account-avatar-sm">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={displayName} />
                    ) : (
                      <span>{getInitials(displayName)}</span>
                    )}
                  </div>
                  <div className="account-identity-meta">
                    <strong>{displayName}</strong>
                    <button
                      type="button"
                      className="account-edit-shortcut"
                      onClick={() => setTab('profile')}
                    >
                      <PencilSimple size={12} aria-hidden="true" />
                      <span>Sửa hồ sơ</span>
                    </button>
                  </div>
                </div>

                {/* Member Tier Bar */}
                <div className="account-tier-box">
                  <div className="account-tier-head">
                    <span className="account-tier-name">
                      <Crown size={14} weight="fill" aria-hidden="true" />
                      <span>{memberTier.name}</span>
                    </span>
                    <span className="account-tier-spend">
                      {formatVnd(totalSpentVnd)}
                    </span>
                  </div>
                  <div className="account-tier-track" aria-hidden="true">
                    <div
                      className="account-tier-fill"
                      style={{ width: `${Math.max(8, memberTier.progressPct)}%` }}
                    />
                  </div>
                  <p className="account-tier-hint">
                    {memberTier.nextName
                      ? `Mua thêm ${formatVnd(memberTier.remainingVnd)} để lên ${memberTier.nextName}`
                      : 'Bạn đang ở hạng ưu đãi cao nhất tại Zendo.'}
                  </p>
                </div>
              </div>

              <nav className="account-nav" aria-label="Danh mục tài khoản">
                <div className="account-nav-group">
                  <span className="account-nav-group-label">
                    <UserCircle size={16} weight="duotone" aria-hidden="true" />
                    <span>Tài khoản của tôi</span>
                  </span>
                  <div className="account-nav-sublist">
                    <button
                      type="button"
                      className={`account-nav-subitem ${activeTab === 'profile' ? 'is-active' : ''}`}
                      onClick={() => setTab('profile')}
                    >
                      <span>Hồ sơ</span>
                    </button>
                    <button
                      type="button"
                      className={`account-nav-subitem ${activeTab === 'addresses' ? 'is-active' : ''}`}
                      onClick={() => setTab('addresses')}
                    >
                      <span>Địa chỉ</span>
                      {(profile?.addresses.length ?? 0) > 0 && (
                        <small>{profile?.addresses.length}</small>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`account-nav-subitem ${activeTab === 'security' ? 'is-active' : ''}`}
                      onClick={() => setTab('security')}
                    >
                      <span>Đổi mật khẩu</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className={`account-nav-item ${activeTab === 'orders' ? 'is-active' : ''}`}
                  onClick={() => setTab('orders')}
                >
                  <Package size={17} weight="duotone" aria-hidden="true" />
                  <span>Đơn mua</span>
                  {orders.length > 0 && <small>{orders.length}</small>}
                </button>

                <button
                  type="button"
                  className={`account-nav-item ${activeTab === 'vouchers' ? 'is-active' : ''}`}
                  onClick={() => setTab('vouchers')}
                >
                  <Ticket size={17} weight="duotone" aria-hidden="true" />
                  <span>Kho Voucher</span>
                  {allShopVouchers.length > 0 && (
                    <small>{allShopVouchers.length}</small>
                  )}
                </button>

                <button
                  type="button"
                  className={`account-nav-item ${activeTab === 'wishlist' ? 'is-active' : ''}`}
                  onClick={() => setTab('wishlist')}
                >
                  <Heart size={17} weight="duotone" aria-hidden="true" />
                  <span>Sản phẩm đã lưu</span>
                  {wishlistProducts.length > 0 && (
                    <small>{wishlistProducts.length}</small>
                  )}
                </button>

                <button
                  type="button"
                  className={`account-nav-item ${activeTab === 'notifications' ? 'is-active' : ''}`}
                  onClick={() => setTab('notifications')}
                >
                  <Bell size={17} weight="duotone" aria-hidden="true" />
                  <span>Thông báo</span>
                  {unreadNotifCount > 0 && (
                    <span className="account-nav-badge">{unreadNotifCount}</span>
                  )}
                </button>

                <div className="account-nav-divider" />

                <button
                  type="button"
                  className="account-nav-logout"
                  onClick={handleLogout}
                >
                  <SignOut size={17} aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </nav>
            </aside>

            {/* Right Dynamic Content Canvas */}
            <section className="account-panel" aria-live="polite">
              {loading && !profile ? (
                <div className="account-loading">Đang tải thông tin tài khoản...</div>
              ) : (
                <>
                  {/* TAB 1: PROFILE */}
                  {activeTab === 'profile' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Hồ sơ của tôi</Heading>
                          <p>
                            Quản lý thông tin hồ sơ để bảo mật tài khoản và tự động điền thông tin nhận hàng.
                          </p>
                        </div>
                      </div>

                      <form className="account-profile-grid" onSubmit={handleSaveProfile}>
                        <div className="account-profile-fields">
                          <div className="account-form-row">
                            <label>Email đăng nhập</label>
                            <div className="account-readonly-val">
                              <span>
                                {revealEmail ? displayEmail : maskEmail(displayEmail)}
                              </span>
                              <button
                                type="button"
                                className="account-link-btn"
                                onClick={() => setRevealEmail((v) => !v)}
                              >
                                {revealEmail ? 'Ẩn' : 'Hiện'}
                              </button>
                            </div>
                          </div>

                          <div className="account-form-row">
                            <label htmlFor="acc-fullname">Họ và tên</label>
                            <input
                              id="acc-fullname"
                              type="text"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Nhập họ tên người mua"
                              required
                              minLength={2}
                              maxLength={80}
                            />
                          </div>

                          <div className="account-form-row">
                            <label htmlFor="acc-phone">Số điện thoại</label>
                            <input
                              id="acc-phone"
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="Ví dụ: 0905111003"
                            />
                          </div>

                          <div className="account-form-row">
                            <label>Giới tính</label>
                            <div className="account-radio-group" role="radiogroup">
                              {(
                                [
                                  { code: 'MALE', label: 'Nam' },
                                  { code: 'FEMALE', label: 'Nữ' },
                                  { code: 'OTHER', label: 'Khác' },
                                ] as Array<{ code: BuyerGender; label: string }>
                              ).map((opt) => (
                                <button
                                  key={opt.code}
                                  type="button"
                                  role="radio"
                                  aria-checked={gender === opt.code}
                                  className={`account-choice-pill ${gender === opt.code ? 'is-selected' : ''}`}
                                  onClick={() => setGender(opt.code)}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="account-form-row">
                            <label htmlFor="acc-dob">Ngày sinh</label>
                            <input
                              id="acc-dob"
                              type="date"
                              value={dateOfBirth}
                              onChange={(e) => setDateOfBirth(e.target.value)}
                            />
                          </div>

                          <div className="account-form-row is-actions">
                            <span />
                            <button
                              type="submit"
                              className="account-btn-primary"
                              disabled={savingProfile}
                            >
                              {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
                            </button>
                          </div>
                        </div>

                        <div className="account-avatar-column">
                          <div className="account-avatar-lg">
                            {avatarUrl ? (
                              <img src={avatarUrl} alt={displayName} />
                            ) : (
                              <span>{getInitials(displayName)}</span>
                            )}
                          </div>
                          <label className="account-avatar-upload-btn">
                            <Camera size={15} aria-hidden="true" />
                            <span>Chọn ảnh</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              style={{ display: 'none' }}
                              onChange={(e) => void handleAvatarSelected(e)}
                            />
                          </label>
                          {avatarUrl && (
                            <button
                              type="button"
                              className="account-link-btn is-muted"
                              onClick={() => setAvatarUrl(null)}
                            >
                              Dùng chữ cái mặc định
                            </button>
                          )}
                          <p className="account-avatar-note">
                            Dung lượng tối đa 2 MB · Định dạng JPEG, PNG, WebP.
                          </p>
                        </div>
                      </form>

                      <div className="account-kpi-strip">
                        <button
                          type="button"
                          className="account-kpi-card"
                          onClick={() => setTab('orders')}
                        >
                          <Package size={18} weight="duotone" />
                          <strong>{orders.length}</strong>
                          <span>Tổng đơn hàng</span>
                        </button>
                        <button
                          type="button"
                          className="account-kpi-card"
                          onClick={() => setTab('orders')}
                        >
                          <Truck size={18} weight="duotone" />
                          <strong>{orderCounts.shipping}</strong>
                          <span>Đang giao</span>
                        </button>
                        <button
                          type="button"
                          className="account-kpi-card"
                          onClick={() => setTab('vouchers')}
                        >
                          <Ticket size={18} weight="duotone" />
                          <strong>{allShopVouchers.length}</strong>
                          <span>Voucher sẵn dùng</span>
                        </button>
                        <button
                          type="button"
                          className="account-kpi-card"
                          onClick={() => setTab('wishlist')}
                        >
                          <Heart size={18} weight="duotone" />
                          <strong>{wishlistProducts.length}</strong>
                          <span>Sản phẩm đã lưu</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ADDRESSES */}
                  {activeTab === 'addresses' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Địa chỉ của tôi</Heading>
                          <p>
                            Địa chỉ mặc định sẽ tự động điền vào bước Thanh toán &amp; tính phí vận chuyển chính xác.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="account-btn-primary"
                          onClick={openAddAddressModal}
                        >
                          <Plus size={16} weight="bold" aria-hidden="true" />
                          <span>Thêm địa chỉ mới</span>
                        </button>
                      </div>

                      {!profile || profile.addresses.length === 0 ? (
                        <div className="account-empty-state">
                          <MapPin size={34} weight="duotone" aria-hidden="true" />
                          <strong>Bạn chưa lưu địa chỉ giao hàng nào</strong>
                          <p>
                            Thêm địa chỉ nhận hàng để đặt đơn nhanh 1 chạm và ước tính phí giao hàng hỏa tốc chính xác.
                          </p>
                          <button
                            type="button"
                            className="account-btn-primary"
                            onClick={openAddAddressModal}
                          >
                            <Plus size={15} weight="bold" />
                            <span>Thêm địa chỉ đầu tiên</span>
                          </button>
                        </div>
                      ) : (
                        <div className="account-address-list">
                          {profile.addresses.map((addr, idx) => (
                            <article
                              key={`${addr.recipientName}-${addr.phone}-${idx}`}
                              className={`account-address-card ${addr.isDefault ? 'is-default' : ''}`}
                            >
                              <div className="account-address-info">
                                <div className="account-address-top">
                                  <strong>{addr.recipientName}</strong>
                                  <span className="account-address-sep">|</span>
                                  <span className="account-address-phone">{addr.phone}</span>
                                </div>
                                <p className="account-address-line">{addr.addressLine}</p>
                                <div className="account-address-tags">
                                  {addr.isDefault && (
                                    <span className="account-tag is-default">Mặc định</span>
                                  )}
                                  <span className="account-tag">
                                    {addr.label === 'OFFICE' ? (
                                      <>
                                        <Briefcase size={11} aria-hidden="true" /> Văn phòng
                                      </>
                                    ) : addr.label === 'OTHER' ? (
                                      'Khác'
                                    ) : (
                                      <>
                                        <House size={11} aria-hidden="true" /> Nhà riêng
                                      </>
                                    )}
                                  </span>
                                  {typeof addr.lat === 'number' &&
                                    typeof addr.lng === 'number' && (
                                      <span className="account-tag is-gps">
                                        <MapPin size={11} weight="fill" aria-hidden="true" /> Đã định vị GPS
                                      </span>
                                    )}
                                </div>
                              </div>

                              <div className="account-address-actions">
                                <div className="account-address-links">
                                  <button
                                    type="button"
                                    className="account-link-btn"
                                    onClick={() => openEditAddressModal(addr, idx)}
                                  >
                                    Cập nhật
                                  </button>
                                  <button
                                    type="button"
                                    className="account-link-btn is-danger"
                                    disabled={busyAddrIdx === idx}
                                    onClick={() => void handleDeleteAddress(idx)}
                                  >
                                    Xóa
                                  </button>
                                </div>
                                {!addr.isDefault && (
                                  <button
                                    type="button"
                                    className="account-btn-outline-sm"
                                    disabled={busyAddrIdx === idx}
                                    onClick={() => void handleSetDefaultAddress(idx)}
                                  >
                                    Thiết lập mặc định
                                  </button>
                                )}
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: SECURITY / CHANGE PASSWORD */}
                  {activeTab === 'security' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Đổi mật khẩu &amp; Bảo mật</Heading>
                          <p>
                            Để bảo vệ tài khoản, vui lòng không chia sẻ mật khẩu với người khác.
                          </p>
                        </div>
                      </div>

                      <form
                        className="account-security-form"
                        onSubmit={handleChangePassword}
                      >
                        <div className="account-form-row">
                          <label htmlFor="acc-cur-pw">Mật khẩu hiện tại</label>
                          <div className="account-pw-input">
                            <input
                              id="acc-cur-pw"
                              type={showPasswords ? 'text' : 'password'}
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              required
                              autoComplete="current-password"
                            />
                            <button
                              type="button"
                              aria-label="Hiện/ẩn mật khẩu"
                              onClick={() => setShowPasswords((v) => !v)}
                            >
                              {showPasswords ? <EyeSlash size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </div>

                        <div className="account-form-row">
                          <label htmlFor="acc-new-pw">Mật khẩu mới</label>
                          <div>
                            <div className="account-pw-input">
                              <input
                                id="acc-new-pw"
                                type={showPasswords ? 'text' : 'password'}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                required
                                minLength={6}
                                autoComplete="new-password"
                                placeholder="Tối thiểu 6 ký tự"
                              />
                            </div>
                            {passwordStrength && (
                              <span
                                className={`account-pw-strength ${passwordStrength.cls}`}
                              >
                                Độ mạnh: {passwordStrength.label}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="account-form-row">
                          <label htmlFor="acc-cfm-pw">Xác nhận mật khẩu mới</label>
                          <div className="account-pw-input">
                            <input
                              id="acc-cfm-pw"
                              type={showPasswords ? 'text' : 'password'}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              required
                              minLength={6}
                              autoComplete="new-password"
                            />
                          </div>
                        </div>

                        <div className="account-form-row is-actions">
                          <span />
                          <button
                            type="submit"
                            className="account-btn-primary"
                            disabled={changingPassword}
                          >
                            <Key size={15} weight="bold" aria-hidden="true" />
                            <span>
                              {changingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                            </span>
                          </button>
                        </div>
                      </form>

                      <div className="account-security-cards">
                        <div className="account-security-pill">
                          <ShieldCheck size={18} weight="fill" aria-hidden="true" />
                          <div>
                            <strong>Bảo vệ tài khoản &amp; mật khẩu an toàn</strong>
                            <span>Mật khẩu được mã hóa một chiều bảo mật trên hệ thống.</span>
                          </div>
                        </div>
                        <div className="account-security-pill">
                          <LockSimple size={18} weight="fill" aria-hidden="true" />
                          <div>
                            <strong>Quyền riêng tư ảnh thử đồ</strong>
                            <span>Ảnh cá nhân tải lên chỉ dùng tạm thời để xử lý gợi ý, không lưu trữ công khai.</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: ORDERS & REVIEWS HUB */}
                  {activeTab === 'orders' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Đơn mua &amp; Đánh giá của tôi</Heading>
                          <p>
                            Tổng quan trạng thái đơn hàng và lịch sử đánh giá xác thực của bạn.
                          </p>
                        </div>
                        <Link className="account-btn-outline-sm" to="/orders">
                          Mở trang Đơn mua đầy đủ
                        </Link>
                      </div>

                      {/* 5 Shopee-Style Order Status Counters */}
                      <div className="account-order-status-bar">
                        {(
                          [
                            {
                              key: 'UNPAID',
                              label: 'Chờ thanh toán',
                              count: orderCounts.unpaid,
                              icon: CreditCard,
                            },
                            {
                              key: 'PENDING_CONFIRM',
                              label: 'Chờ xác nhận',
                              count: orderCounts.pending,
                              icon: Package,
                            },
                            {
                              key: 'CONFIRMED',
                              label: 'Đang chuẩn bị',
                              count: orderCounts.confirmed,
                              icon: Storefront,
                            },
                            {
                              key: 'SHIPPING',
                              label: 'Đang giao',
                              count: orderCounts.shipping,
                              icon: Truck,
                            },
                            {
                              key: 'NEEDS_REVIEW',
                              label: 'Chờ đánh giá',
                              count: orderCounts.needsReview,
                              icon: Star,
                            },
                          ] as const
                        ).map((slot) => {
                          const Icon = slot.icon;
                          const isPicked = orderQuickFilter === slot.key;
                          return (
                            <button
                              key={slot.key}
                              type="button"
                              className={`account-order-stat ${isPicked ? 'is-active' : ''}`}
                              onClick={() =>
                                setOrderQuickFilter(isPicked ? 'ALL' : slot.key)
                              }
                            >
                              <span className="account-order-stat-icon">
                                <Icon size={20} weight="duotone" aria-hidden="true" />
                                {slot.count > 0 && <small>{slot.count}</small>}
                              </span>
                              <span>{slot.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {filteredOrders.length === 0 ? (
                        <div className="account-empty-state">
                          <Package size={32} weight="duotone" />
                          <strong>Chưa có đơn hàng nào trong mục này</strong>
                          <p>Khám phá hơn 100+ sản phẩm Thời trang &amp; Sắc đẹp chính hãng trên sàn.</p>
                          <Link className="account-btn-primary" to="/">
                            Mua sắm ngay
                          </Link>
                        </div>
                      ) : (
                        <div className="account-orders-list">
                          {filteredOrders.slice(0, 6).map((order) => {
                            const statusMeta = ORDER_STATUS_VI[order.orderStatus];
                            const firstItem = order.items[0];
                            return (
                              <article key={order.id} className="account-order-row">
                                <div className="account-order-row-head">
                                  <div className="account-order-shop">
                                    <Storefront size={15} weight="duotone" />
                                    <strong>{order.shopName}</strong>
                                    <span>· #{order.orderCode}</span>
                                  </div>
                                  <span
                                    className={`account-status-badge ${statusMeta.tone}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                </div>
                                <div className="account-order-row-body">
                                  {firstItem?.imageUrl ? (
                                    <img
                                      src={firstItem.imageUrl}
                                      alt={firstItem.productName}
                                      className="account-order-thumb"
                                    />
                                  ) : (
                                    <div className="account-order-thumb is-fallback">
                                      <Package size={20} />
                                    </div>
                                  )}
                                  <div className="account-order-info">
                                    <strong>
                                      {firstItem?.productName ?? 'Đơn hàng Zendo'}
                                    </strong>
                                    <span>
                                      {order.items.length > 1
                                        ? `và ${order.items.length - 1} sản phẩm khác · `
                                        : ''}
                                      Đặt ngày {formatDateVi(order.createdAt)} ·{' '}
                                      {order.shippingChannel === 'EXPRESS_2H'
                                        ? 'Hỏa tốc 2H'
                                        : 'Tiêu chuẩn'}
                                    </span>
                                  </div>
                                  <div className="account-order-total">
                                    <strong>{formatVnd(order.grandTotal)}</strong>
                                    <Link to="/orders" className="account-link-btn">
                                      Chi tiết &amp; bản đồ
                                    </Link>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}

                      {/* Buyer's Verified Reviews */}
                      {reviews.length > 0 && (
                        <div className="account-reviews-subblock">
                          <Heading level={3}>
                            Đánh giá gần đây của bạn ({reviews.length})
                          </Heading>
                          <div className="account-reviews-grid">
                            {reviews.slice(0, 4).map((rev) => (
                              <div key={rev.id} className="account-review-mini">
                                <div className="account-review-mini-head">
                                  <span className="account-stars">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                      <Star
                                        key={i}
                                        size={13}
                                        weight={i < rev.rating ? 'fill' : 'regular'}
                                      />
                                    ))}
                                  </span>
                                  {rev.aiSummary?.status === 'COMPLETED' && (
                                    <span className="account-tag is-gps">
                                      <ShieldCheck size={11} weight="fill" /> Tin cậy{' '}
                                      {Math.round(
                                        (rev.aiSummary.credibilityWeight ?? 1) * 100,
                                      )}
                                      %
                                    </span>
                                  )}
                                </div>
                                <p>{rev.content}</p>
                                {rev.aiSummary?.aspects &&
                                  rev.aiSummary.aspects.length > 0 && (
                                    <div className="account-aspect-tags">
                                      {rev.aiSummary.aspects.slice(0, 3).map((a) => (
                                        <span key={a.aspect} className="account-tag">
                                          {ASPECT_LABELS_VI[a.aspect] ?? a.aspect}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 5: VOUCHER WALLET */}
                  {activeTab === 'vouchers' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Kho Voucher của tôi</Heading>
                          <p>
                            Lưu sẵn mã ưu đãi chính hãng từ các gian hàng Mall để áp dụng ngay tại bước Thanh toán.
                          </p>
                        </div>
                        <div className="account-pill-tabs">
                          <button
                            type="button"
                            className={voucherFilter === 'ALL' ? 'is-active' : ''}
                            onClick={() => setVoucherFilter('ALL')}
                          >
                            Tất cả ({allShopVouchers.length})
                          </button>
                          <button
                            type="button"
                            className={voucherFilter === 'SAVED' ? 'is-active' : ''}
                            onClick={() => setVoucherFilter('SAVED')}
                          >
                            Đã lưu ({savedVoucherCount})
                          </button>
                        </div>
                      </div>

                      {visibleVouchers.length === 0 ? (
                        <div className="account-empty-state">
                          <Ticket size={34} weight="duotone" />
                          <strong>
                            {voucherFilter === 'SAVED'
                              ? 'Bạn chưa lưu mã giảm giá nào'
                              : 'Hiện chưa có mã giảm giá đang mở'}
                          </strong>
                          <p>
                            Chuyển sang tab &ldquo;Tất cả&rdquo; để lưu mã từ La Roche-Posay, TEELAB VIETNAM và các shop Mall.
                          </p>
                        </div>
                      ) : (
                        <div className="account-voucher-grid">
                          {visibleVouchers.map((entry) => {
                            const { voucher } = entry;
                            const isSaved =
                              savedVoucherKeys.includes(entry.key) ||
                              savedVoucherKeys.includes(voucher.code);
                            const discountHeadline =
                              voucher.discountType === 'PERCENT'
                                ? `GIẢM ${voucher.discountValue}%`
                                : `GIẢM ${Math.round(voucher.discountValue / 1000)}K`;
                            return (
                              <article key={entry.key} className="account-voucher-ticket">
                                <div className="account-voucher-stub">
                                  <strong>{discountHeadline}</strong>
                                  <span>{entry.shopName}</span>
                                </div>
                                <div className="account-voucher-body">
                                  <div className="account-voucher-title">
                                    <strong>{voucher.title}</strong>
                                    <code>{voucher.code}</code>
                                  </div>
                                  <p className="account-voucher-meta">
                                    Đơn tối thiểu {formatVnd(voucher.minOrderValue)}
                                    {voucher.maxDiscount
                                      ? ` · Tối đa ${formatVnd(voucher.maxDiscount)}`
                                      : ''}
                                  </p>
                                  <div className="account-voucher-actions">
                                    <button
                                      type="button"
                                      className={`account-btn-outline-sm ${isSaved ? 'is-saved' : ''}`}
                                      onClick={() => handleToggleSaveVoucher(entry)}
                                    >
                                      {isSaved ? (
                                        <>
                                          <Check size={13} weight="bold" /> Đã lưu
                                        </>
                                      ) : (
                                        'Lưu mã'
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      className="account-link-btn"
                                      onClick={() => handleCopyVoucher(voucher.code)}
                                    >
                                      <Copy size={13} aria-hidden="true" />
                                      <span>
                                        {copiedCode === voucher.code
                                          ? 'Đã chép'
                                          : 'Sao chép'}
                                      </span>
                                    </button>
                                    <Link
                                      className="account-link-btn is-plum"
                                      to={buildShopPath({
                                        shopId: entry.shopId,
                                        shopName: entry.shopName,
                                        shopSlug: entry.shopSlug,
                                      })}
                                    >
                                      Dùng ngay
                                    </Link>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 6: WISHLIST */}
                  {activeTab === 'wishlist' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Sản phẩm đã lưu</Heading>
                          <p>
                            Danh sách sản phẩm bạn đã thả tim trên MIXI — dễ dàng xem lại, so sánh hoặc mua ngay.
                          </p>
                        </div>
                      </div>

                      {wishlistProducts.length === 0 ? (
                        <div className="account-empty-state">
                          <Heart size={34} weight="duotone" />
                          <strong>Chưa có sản phẩm yêu thích nào</strong>
                          <p>
                            Nhấn biểu tượng trái tim trên bất kỳ sản phẩm nào ở Trang chủ để lưu lại xem sau.
                          </p>
                          <Link className="account-btn-primary" to="/">
                            Khám phá sản phẩm
                          </Link>
                        </div>
                      ) : (
                        <div className="account-wishlist-grid">
                          {wishlistProducts.map((product) => {
                            const minPrice = product.variants.length
                              ? Math.min(...product.variants.map((v) => v.sellingPrice))
                              : 0;
                            const rating =
                              product.reviewSummary?.trustWeightedRating ??
                              product.reviewSummary?.avgRating ??
                              0;
                            return (
                              <article key={product.id} className="account-wish-card">
                                <Link
                                  to={`/products/${encodeURIComponent(product.id)}`}
                                  className="account-wish-media"
                                >
                                  <img
                                    src={getProductImageUrl(product)}
                                    alt={product.name}
                                  />
                                </Link>
                                <div className="account-wish-body">
                                  <span className="account-wish-shop">
                                    {product.shopName}
                                  </span>
                                  <Link
                                    to={`/products/${encodeURIComponent(product.id)}`}
                                    className="account-wish-title"
                                  >
                                    {product.name}
                                  </Link>
                                  <div className="account-wish-price-row">
                                    <strong>{formatVnd(minPrice)}</strong>
                                    {rating > 0 && (
                                      <span>
                                        <Star size={12} weight="fill" />{' '}
                                        {rating.toFixed(1)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="account-wish-actions">
                                    <Link
                                      to={`/products/${encodeURIComponent(product.id)}`}
                                      className="account-btn-outline-sm"
                                    >
                                      Xem sản phẩm
                                    </Link>
                                    <button
                                      type="button"
                                      className="account-icon-btn"
                                      title="Bỏ khỏi danh sách đã lưu"
                                      aria-label={`Bỏ lưu ${product.name}`}
                                      onClick={() => handleRemoveFavorite(product.id)}
                                    >
                                      <Trash size={15} />
                                    </button>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 7: NOTIFICATIONS */}
                  {activeTab === 'notifications' && (
                    <div className="account-section">
                      <div className="account-section-head">
                        <div>
                          <Heading level={2}>Thông báo của tôi</Heading>
                          <p>
                            Cập nhật trạng thái giao hàng, phản hồi đánh giá và ưu đãi từ gian hàng.
                          </p>
                        </div>
                        <div className="account-notif-head-actions">
                          <div className="account-pill-tabs">
                            <button
                              type="button"
                              className={notifFilter === 'ALL' ? 'is-active' : ''}
                              onClick={() => setNotifFilter('ALL')}
                            >
                              Tất cả
                            </button>
                            <button
                              type="button"
                              className={notifFilter === 'ORDER' ? 'is-active' : ''}
                              onClick={() => setNotifFilter('ORDER')}
                            >
                              Đơn hàng
                            </button>
                            <button
                              type="button"
                              className={notifFilter === 'PROMO' ? 'is-active' : ''}
                              onClick={() => setNotifFilter('PROMO')}
                            >
                              Khuyến mãi
                            </button>
                          </div>
                          {unreadNotifCount > 0 && (
                            <button
                              type="button"
                              className="account-link-btn"
                              onClick={handleMarkAllNotifsRead}
                            >
                              Đánh dấu đã đọc
                            </button>
                          )}
                        </div>
                      </div>

                      {visibleNotifications.length === 0 ? (
                        <div className="account-empty-state">
                          <Bell size={34} weight="duotone" />
                          <strong>Chưa có thông báo mới</strong>
                          <p>Mọi cập nhật đơn hàng và khuyến mãi sẽ hiển thị tại đây.</p>
                        </div>
                      ) : (
                        <div className="account-notif-list">
                          {visibleNotifications.map((item) => {
                            const isRead = readNotifIds.includes(item.id);
                            return (
                              <article
                                key={item.id}
                                className={`account-notif-row ${isRead ? 'is-read' : 'is-unread'}`}
                              >
                                <div className="account-notif-icon">
                                  {item.category === 'PROMO' ? (
                                    <Ticket size={18} weight="duotone" />
                                  ) : item.category === 'TRUST' ? (
                                    <Sparkle size={18} weight="duotone" />
                                  ) : (
                                    <Truck size={18} weight="duotone" />
                                  )}
                                </div>
                                <div className="account-notif-content">
                                  <strong>{item.title}</strong>
                                  <p>{item.body}</p>
                                  <small>{formatDateVi(item.timestamp)}</small>
                                </div>
                                <Link
                                  to={item.actionHref}
                                  className="account-btn-outline-sm"
                                >
                                  {item.actionLabel}
                                </Link>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Add / Edit Address Modal (Goong Map Integrated) */}
      {addressModalOpen && (
        <div
          className="account-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Cập nhật địa chỉ giao hàng"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddressModalOpen(false);
          }}
        >
          <div className="account-modal-card">
            <div className="account-modal-head">
              <Heading level={3}>
                {editingAddressIdx === null
                  ? 'Thêm địa chỉ giao hàng mới'
                  : 'Cập nhật địa chỉ giao hàng'}
              </Heading>
              <button
                type="button"
                className="account-icon-btn"
                aria-label="Đóng hộp thoại"
                onClick={() => setAddressModalOpen(false)}
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <form className="account-modal-form" onSubmit={handleSaveAddress}>
              <div className="account-modal-two-col">
                <label className="account-field">
                  <span>Họ và tên người nhận</span>
                  <input
                    type="text"
                    value={addrRecipient}
                    onChange={(e) => setAddrRecipient(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    required
                  />
                </label>
                <label className="account-field">
                  <span>Số điện thoại</span>
                  <input
                    type="tel"
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    placeholder="0905111003"
                    required
                  />
                </label>
              </div>

              {/* Tìm nhanh địa chỉ */}
              <div className="account-field">
                <span>Tìm nhanh địa chỉ trên bản đồ</span>
                <div className="account-place-search">
                  <MagnifyingGlass size={16} aria-hidden="true" />
                  <input
                    type="text"
                    value={placeQuery}
                    onChange={(e) => setPlaceQuery(e.target.value)}
                    placeholder="Nhập tên đường, tòa nhà hoặc quận/huyện..."
                  />
                </div>
                {predictions.length > 0 && (
                  <div className="account-place-dropdown">
                    {predictions.slice(0, 5).map((pred) => (
                      <button
                        key={pred.placeId}
                        type="button"
                        onClick={() => void handlePickPrediction(pred)}
                      >
                        <MapPin size={14} weight="fill" aria-hidden="true" />
                        <span>{pred.description}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Demo Presets */}
              <div className="account-preset-row">
                {DEMO_LOCATION_PRESETS.slice(0, 4).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="account-preset-chip"
                    onClick={() => {
                      setAddrProvince(preset.province);
                      setAddrLine(preset.addressLine);
                      setAddrCoords({ lat: preset.lat, lng: preset.lng });
                    }}
                  >
                    <MapPin size={12} weight="fill" aria-hidden="true" />
                    <span>{preset.province} · {preset.addressLine.split(',')[0]}</span>
                  </button>
                ))}
              </div>

              <div className="account-modal-two-col">
                <label className="account-field">
                  <span>Tỉnh / Thành phố</span>
                  <select
                    value={addrProvince}
                    onChange={(e) => setAddrProvince(e.target.value)}
                  >
                    {VN_PROVINCE_OPTIONS.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="account-field">
                  <span>Loại địa chỉ</span>
                  <div className="account-radio-group">
                    {(
                      [
                        { code: 'HOME', label: 'Nhà riêng' },
                        { code: 'OFFICE', label: 'Văn phòng' },
                      ] as Array<{ code: AddressLabelType; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        className={`account-choice-pill ${addrLabel === opt.code ? 'is-selected' : ''}`}
                        onClick={() => setAddrLabel(opt.code)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="account-field">
                <span>Địa chỉ chi tiết (Số nhà, tên đường, phường/xã)</span>
                <input
                  type="text"
                  value={addrLine}
                  onChange={(e) => setAddrLine(e.target.value)}
                  placeholder="Ví dụ: 470 Trần Đại Nghĩa, Hòa Quý, Ngũ Hành Sơn, Đà Nẵng"
                  required
                />
              </label>

              <label className="account-checkbox-row">
                <input
                  type="checkbox"
                  checked={addrIsDefault}
                  onChange={(e) => setAddrIsDefault(e.target.checked)}
                />
                <span>Đặt làm địa chỉ giao hàng mặc định</span>
              </label>

              <div className="account-modal-foot">
                <button
                  type="button"
                  className="account-btn-ghost"
                  onClick={() => setAddressModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="account-btn-primary"
                  disabled={savingAddress}
                >
                  {savingAddress ? 'Đang lưu...' : 'Hoàn thành'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BuyerAuthModal
        open={authModalOpen}
        reason="Đăng nhập để quản lý hồ sơ, sổ địa chỉ và kho voucher của bạn."
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(next) => {
          setSession(next);
          setAuthModalOpen(false);
        }}
      />
    </div>
  );
}
