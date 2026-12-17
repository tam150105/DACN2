import { Link } from 'react-router-dom';
import { Heading } from '@astryxdesign/core/Heading';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  CaretDown,
  Check,
  CheckCircle,
  CreditCard,
  Crosshair,
  Lightning,
  Lock,
  MagnifyingGlass,
  MapPin,
  Money,
  Package,
  QrCode,
  Receipt,
  Storefront,
  Ticket,
  Truck,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd, type ProductCategory } from '../services/catalogApi';
import {
  computePlatformVoucherClientDiscount,
  fetchActivePlatformVouchers,
  loadLocalClaimedPlatformVouchers,
  type PlatformVoucherDto,
} from '../services/campaignApi';
import {
  autocompletePlaces,
  BuyerCartResponseDto,
  type BuyNowItem,
  checkoutOrders,
  CheckoutResponseDto,
  computeClientVoucherDiscount,
  DEMO_LOCATION_PRESETS,
  fetchCheckoutPaymentMethods,
  fetchMyProfile,
  fetchShippingQuote,
  geocodePlace,
  loadCollectedShopVouchers,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  PlacePredictionDto,
  saveCollectedShopVoucher,
  ShippingChannel,
  ShopShippingQuoteDto,
  simulateCheckoutSessionVnpay,
  VN_PROVINCE_OPTIONS,
} from '../services/orderApi';
import { SepayCheckoutPanel } from './SepayCheckoutPanel';
import '../styles/checkout-route-map.css';

const CheckoutRouteMap = lazy(() => import('./CheckoutRouteMap'));

interface BuyerCheckoutModalProps {
  open: boolean;
  token: string;
  buyerName: string;
  buyerId: string;
  isDemoBuyer: boolean;
  cart: BuyerCartResponseDto | null;
  buyNow?: BuyNowItem;
  initialResult?: CheckoutResponseDto;
  onClose: () => void;
  onOrdersCompleted: () => void;
  onNavigateOrders: () => void;
}

const ZONE_LABELS: Record<string, string> = {
  SAME_PROVINCE: 'Nội tỉnh',
  SAME_REGION: 'Nội miền',
  INTER_REGION: 'Liên miền',
};

const CHECKOUT_STEPS = [
  { id: 'checkout-address', label: 'Địa chỉ', icon: MapPin },
  { id: 'checkout-delivery', label: 'Giao hàng', icon: Truck },
  { id: 'payment-methods', label: 'Thanh toán', icon: CreditCard },
] as const;

export function BuyerCheckoutModal({
  open,
  token,
  buyerName,
  buyerId,
  isDemoBuyer,
  cart,
  buyNow,
  initialResult,
  onClose,
  onOrdersCompleted,
  onNavigateOrders,
}: BuyerCheckoutModalProps) {
  const addressKey = 'dacn2-checkout-address:' + buyerId;
  const [savedAddress] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(addressKey) ?? 'null') as {
        name: string; phone: string; line: string; province: string;
        coords: { lat: number; lng: number } | null;
      } | null;
    } catch {
      return null;
    }
  });
  const demoAddress = isDemoBuyer ? DEMO_LOCATION_PRESETS[0] : null;
  const [fullName, setFullName] = useState(savedAddress?.name ?? buyerName);
  const [phone, setPhone] = useState(savedAddress?.phone ?? (demoAddress ? '0905111003' : ''));
  const [addressLine, setAddressLine] = useState(savedAddress?.line ?? demoAddress?.addressLine ?? '');
  const [province, setProvince] = useState(savedAddress?.province ?? demoAddress?.province ?? '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    savedAddress ? savedAddress.coords : demoAddress ? { lat: demoAddress.lat, lng: demoAddress.lng } : null,
  );
  const [editingAddress, setEditingAddress] = useState(!savedAddress && !demoAddress);
  const [showMap, setShowMap] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  const requiredAddressInput = !fullName.trim() ? 'checkout-fullname'
    : !/^(?:\+84|0)[0-9]{9}$/.test(phone.replace(/[ .-]/g, '')) ? 'checkout-phone'
      : !province.trim() ? 'checkout-province'
        : !addressLine.trim() ? 'checkout-addressline' : null;
  const addressReady = requiredAddressInput === null;
  const addressConfirmed = addressReady && !editingAddress;

  function focusAddressInput(inputId: string) {
    setEditingAddress(true);
    window.requestAnimationFrame(() => document.getElementById(inputId)?.focus());
  }

  function saveAddress() {
    if (requiredAddressInput) {
      setAddressError('Điền tên người nhận, số điện thoại hợp lệ và địa chỉ giao hàng.');
      focusAddressInput(requiredAddressInput);
      return;
    }
    try {
      sessionStorage.setItem(addressKey, JSON.stringify({
        name: fullName.trim(), phone: phone.trim(), line: addressLine.trim(), province, coords,
      }));
    } catch {
      // Checkout can continue if browser storage is unavailable.
    }
    setAddressError(null);
    setSubmitError(null);
    setEditingAddress(false);
  }

  const [placeQuery, setPlaceQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePredictionDto[]>([]);
  const [placeSource, setPlaceSource] = useState<'GOONG' | 'FALLBACK' | null>(null);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<ShopShippingQuoteDto[]>([]);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState(false);
  const quoteRequest = useRef(0);
  const [quotedInput, setQuotedInput] = useState('');
  const [shopChannels, setShopChannels] = useState<
    Record<string, ShippingChannel>
  >({});
  const [shopVouchers, setShopVouchers] = useState<Record<string, string>>({});
  const [voucherInputs, setVoucherInputs] = useState<Record<string, string>>({});
  const [platformVouchers, setPlatformVouchers] = useState<PlatformVoucherDto[]>([]);
  const [selectedPlatformVoucherCode, setSelectedPlatformVoucherCode] = useState('');
  const [platformVoucherInput, setPlatformVoucherInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [sepayAvailable, setSepayAvailable] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchCheckoutPaymentMethods(token).then(({ sepaySandbox }) => {
      if (active) setSepayAvailable(sepaySandbox === true);
    }).catch(() => {
      if (active) setSepayAvailable(false);
    });
    return () => {
      active = false;
      setSepayAvailable(false);
      setPaymentMethod((method) => method === 'SEPAY_SANDBOX' ? 'COD' : method);
    };
  }, [open, token]);

  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [failedAllShops, setFailedAllShops] = useState<
    Array<{ shopId: string; shopName: string; reason: string }>
  >([]);
  const [result, setResult] = useState<CheckoutResponseDto | null>(initialResult ?? null);
  const [vnpaySimBusy, setVnpaySimBusy] = useState(false);
  const [vnpayNotice, setVnpayNotice] = useState<string | null>(null);

  const wasOpenRef = useRef(false);

  const selectedGroups = useMemo(() => {
    if (!cart) return [];
    return cart.shopGroups
      .map((g) => ({
        ...g,
        selectedItems: g.items.filter((i) => i.selected),
      }))
      .filter((g) => g.selectedItems.length > 0);
  }, [cart]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setSubmitError(null);
      setFailedAllShops([]);
      setResult(initialResult ?? null);
      setVnpayNotice(null);
      const collected = loadCollectedShopVouchers();
      const initialVouchers: Record<string, string> = {};
      const initialInputs: Record<string, string> = {};
      for (const grp of selectedGroups) {
        const savedCode = collected[grp.shopId];
        if (!savedCode) continue;
        const matched = (grp.availableVouchers ?? []).find(
          (v) => v.code.toUpperCase() === savedCode.toUpperCase(),
        );
        if (matched) {
          const check = computeClientVoucherDiscount(matched, grp.selectedSubtotal);
          if (check.eligible) {
            initialVouchers[grp.shopId] = matched.code.toUpperCase();
            initialInputs[grp.shopId] = matched.code.toUpperCase();
          }
        }
      }
      setShopVouchers(initialVouchers);
      setVoucherInputs(initialInputs);
      setIdempotencyKey(`web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    }

  }, [open, buyerName, initialResult, selectedGroups]);

  useEffect(() => {
    if (!open || !token || savedAddress || initialResult) return;
    let cancelled = false;
    void fetchMyProfile(token)
      .then((profile) => {
        if (cancelled) return;
        const primary =
          profile.addresses.find((item) => item.isDefault) ?? profile.addresses[0];
        if (!primary) return;
        setFullName(primary.recipientName || profile.fullName || buyerName);
        if (primary.phone) setPhone(primary.phone);
        if (primary.addressLine) setAddressLine(primary.addressLine);
        if (primary.province) setProvince(primary.province);
        if (
          typeof primary.lat === 'number' &&
          typeof primary.lng === 'number'
        ) {
          setCoords({ lat: primary.lat, lng: primary.lng });
        }
        setEditingAddress(false);
      })
      .catch(() => {
        // Fallback smoothly to demo preset or manual input.
      });
    return () => {
      cancelled = true;
    };
  }, [open, token, savedAddress, buyerName, initialResult]);

  const resultId = result?.checkoutSession.id;
  useEffect(() => {
    if (resultId) window.scrollTo(0, 0);
  }, [resultId]);

  // Debounced Goong Place Autocomplete
  useEffect(() => {
    if (!open) return;
    const trimmed = placeQuery.trim();
    if (!trimmed || !editingAddress) {
      setPredictions([]);
      setSearchingPlaces(false);
      return;
    }
    let cancelled = false;
    setSearchingPlaces(true);
    const timer = setTimeout(() => {
      void autocompletePlaces(trimmed)
        .then((res) => {
          if (cancelled) return;
          setPredictions(res.predictions);
          setPlaceSource(res.source);
        })
        .catch(() => {
          if (!cancelled) setPredictions([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingPlaces(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, placeQuery, editingAddress]);

  // Refresh per-shop 2-channel shipping quotes when address / selected items change
  const quoteInput = JSON.stringify([province, addressLine, coords, selectedGroups.map(
    ({ shopId, selectedWeightGrams }) => [shopId, selectedWeightGrams],
  )]);
  const quotesReady = quotedInput === quoteInput && selectedGroups.length > 0 &&
    selectedGroups.every((group) => quotes.some((quote) => quote.shopId === group.shopId));
  const loadQuotes = useCallback(async () => {
    const request = ++quoteRequest.current;
    if (!open || selectedGroups.length === 0 || !province.trim() || !addressLine.trim()) {
      setQuotes([]);
      setQuoting(false);
      setQuoteError(false);
      return;
    }
    setQuoting(true);
    setQuoteError(false);
    try {
      const resp = await fetchShippingQuote({
        destinationAddress: {
          province: province.trim(),
          addressLine: addressLine.trim(),
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        },
        shopItems: selectedGroups.map((g) => ({
          shopId: g.shopId,
          totalWeightGrams: Math.max(1, g.selectedWeightGrams),
        })),
      });
      if (request !== quoteRequest.current) return;
      setQuotes(resp.quotes);
      setQuotedInput(quoteInput);
      setQuoteError(resp.quotes.length !== selectedGroups.length);
      setShopChannels((prev) => {
        const next: Record<string, ShippingChannel> = { ...prev };
        for (const q of resp.quotes) {
          const existing = next[q.shopId];
          if (existing === 'EXPRESS_2H' && !q.channels.EXPRESS_2H.eligible) {
            next[q.shopId] = 'STANDARD';
          } else if (!existing) {
            next[q.shopId] = 'STANDARD';
          }
        }
        return next;
      });
    } catch {
      if (request !== quoteRequest.current) return;
      setQuotes([]);
      setQuoteError(true);
    } finally {
      if (request === quoteRequest.current) setQuoting(false);
    }
  }, [open, selectedGroups, province, addressLine, coords, quoteInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadQuotes(), 220);
    return () => {
      window.clearTimeout(timer);
      quoteRequest.current += 1;
    };
  }, [loadQuotes]);

  // Keep idempotency key synced with parameter changes prior to submit
  useEffect(() => {
    if (!open || result) return;
    setIdempotencyKey(`web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  }, [open, result, province, addressLine, paymentMethod, shopChannels, shopVouchers]);

  if (!open) return null;

  async function handleSelectPrediction(pred: PlacePredictionDto) {
    setSearchingPlaces(true);
    setPredictions([]);
    setPlaceQuery('');
    try {
      const geo = await geocodePlace({ placeId: pred.placeId });
      setAddressLine(geo.addressLine || pred.description);
      if (geo.province || pred.province) setProvince(geo.province || pred.province);
      setCoords({ lat: geo.lat, lng: geo.lng });
      setGpsStatus(
        `Đã ghim tọa độ ${geo.source === 'GOONG' ? 'bản đồ' : 'hệ thống'}: ${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)}`,
      );
    } catch {
      setAddressLine(pred.description);
      if (pred.province) setProvince(pred.province);
      setCoords(null);
      setGpsStatus('Kiểm tra tỉnh và địa chỉ trước khi tiếp tục.');
    } finally {
      setSearchingPlaces(false);
    }
  }

  function handleUseBrowserGps() {
    if (!navigator.geolocation) {
      setGpsStatus('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus('Đang lấy tọa độ GPS thiết bị...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const geo = await geocodePlace({ lat: latitude, lng: longitude });
          setAddressLine(geo.addressLine);
          setProvince(geo.province);
          setCoords({ lat: geo.lat, lng: geo.lng });
          setPlaceQuery('');
          setGpsStatus(
            `GPS (${geo.source}): ${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)} · ${geo.province}`,
          );
        } catch {
          setGpsStatus('Chưa tìm được địa chỉ từ GPS. Hãy nhập địa chỉ nhận hàng.');
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        setGpsStatus(
          `Không truy cập được GPS (${err.message}). Bạn có thể nhập địa chỉ nhận hàng.`,
        );
      },
      { enableHighAccuracy: true, timeout: 7000 },
    );
  }

  function applyPreset(preset: (typeof DEMO_LOCATION_PRESETS)[number]) {
    setAddressLine(preset.addressLine);
    setProvince(preset.province);
    setCoords({ lat: preset.lat, lng: preset.lng });
    setPlaceQuery('');
    setPredictions([]);
    setGpsStatus(
      `Đã chọn điểm mẫu: ${preset.province} (${preset.lat.toFixed(4)}, ${preset.lng.toFixed(4)})`,
    );
  }

  useEffect(() => {
    if (!open) return;
    const fromCart = cart?.availablePlatformVouchers;
    if (Array.isArray(fromCart) && fromCart.length > 0) {
      setPlatformVouchers(fromCart);
      return;
    }
    let cancelled = false;
    void fetchActivePlatformVouchers(token).then((list) => {
      if (!cancelled) setPlatformVouchers(list);
    });
    return () => {
      cancelled = true;
    };
  }, [open, token, cart?.availablePlatformVouchers]);

  useEffect(() => {
    if (!open || platformVouchers.length === 0 || selectedPlatformVoucherCode) return;
    const localCodes = loadLocalClaimedPlatformVouchers();
    const claimed = platformVouchers.find(
      (v) => v.isClaimed || localCodes.includes(v.code.toUpperCase()),
    );
    if (claimed) {
      setSelectedPlatformVoucherCode(claimed.code.toUpperCase());
      setPlatformVoucherInput(claimed.code.toUpperCase());
    }
  }, [open, platformVouchers, selectedPlatformVoucherCode]);

  const totalGoods = selectedGroups.reduce(
    (sum, g) => sum + g.selectedSubtotal,
    0,
  );
  const totalShipping = (quotesReady ? quotes : []).reduce((sum, q) => {
    const channel = shopChannels[q.shopId] || 'STANDARD';
    const fee =
      channel === 'EXPRESS_2H' && q.channels.EXPRESS_2H.eligible
        ? (q.channels.EXPRESS_2H.fee ?? q.channels.STANDARD.fee)
        : q.channels.STANDARD.fee;
    return sum + fee;
  }, 0);
  const perShopDiscountMap: Record<string, number> = {};
  let totalVoucherDiscount = 0;
  for (const grp of selectedGroups) {
    const activeCode = (shopVouchers[grp.shopId] ?? '').trim().toUpperCase();
    if (!activeCode) continue;
    const matched = (grp.availableVouchers ?? []).find(
      (v) => v.code.toUpperCase() === activeCode,
    );
    if (matched) {
      const check = computeClientVoucherDiscount(matched, grp.selectedSubtotal);
      if (check.eligible) {
        perShopDiscountMap[grp.shopId] = check.discount;
        totalVoucherDiscount += check.discount;
      }
    }
  }

  const cartCategories = useMemo<ProductCategory[]>(() => {
    const set = new Set<ProductCategory>();
    for (const grp of selectedGroups) {
      for (const it of grp.selectedItems) {
        if (it.category) set.add(it.category);
      }
    }
    return [...set];
  }, [selectedGroups]);

  const subtotalAfterShopVoucher = Math.max(0, totalGoods - totalVoucherDiscount);
  const selectedPlatformVoucher = platformVouchers.find(
    (v) => v.code.toUpperCase() === selectedPlatformVoucherCode.trim().toUpperCase(),
  );
  const platformVoucherEval = selectedPlatformVoucher
    ? computePlatformVoucherClientDiscount(
        selectedPlatformVoucher,
        subtotalAfterShopVoucher,
        cartCategories,
      )
    : { eligible: false, discount: 0, reason: '' };
  const totalPlatformDiscount = platformVoucherEval.eligible ? platformVoucherEval.discount : 0;
  const grandTotal =
    Math.max(0, totalGoods - totalVoucherDiscount - totalPlatformDiscount) + totalShipping;
  const activeStep = !addressConfirmed ? 0 : !quotesReady ? 1 : 2;
  const totalLabel = addressConfirmed && quotesReady ? 'Tổng thanh toán' : 'Tạm tính';
  const paymentLabel = paymentMethod === 'VNPAY_SANDBOX' ? 'VNPay thử nghiệm' : PAYMENT_METHOD_LABELS[paymentMethod];
  const summaryHint = !addressConfirmed
    ? quotesReady ? 'Xác nhận địa chỉ để tiếp tục đặt hàng.' : 'Chưa gồm phí giao hàng.'
    : !quotesReady
      ? quoteError ? 'Thử tính lại phí giao hàng để xem tổng thanh toán.' : 'Đang chờ phí giao hàng để cập nhật tổng tiền.'
      : selectedGroups.length > 1 ? 'Mỗi gian hàng sẽ giao một đơn riêng.' : null;

  const checkoutAction = submitting ? 'Đang đặt hàng…'
    : requiredAddressInput ? 'Điền địa chỉ'
      : editingAddress ? 'Xác nhận địa chỉ'
        : !quotesReady ? (quoteError && !quoting ? 'Thử lại tính phí' : 'Đang tính phí…')
          : paymentMethod !== 'COD' ? 'Đặt hàng và thanh toán' : 'Đặt hàng';

  function handleCheckoutAction() {
    if (requiredAddressInput) {
      focusAddressInput(requiredAddressInput);
    } else if (editingAddress) {
      saveAddress();
    } else if (!quotesReady) {
      if (quoteError && !quoting) void loadQuotes();
    } else {
      void handleSubmitCheckout();
    }
  }

  function handleToggleVoucherChip(shopId: string, code: string) {
    const upper = code.trim().toUpperCase();
    setShopVouchers((prev) => {
      const next = { ...prev };
      if (next[shopId] === upper) {
        delete next[shopId];
      } else {
        next[shopId] = upper;
        saveCollectedShopVoucher(shopId, upper);
      }
      return next;
    });
    setVoucherInputs((prev) => ({
      ...prev,
      [shopId]: shopVouchers[shopId] === upper ? '' : upper,
    }));
  }

  function handleApplyTypedVoucher(shopId: string) {
    const typed = (voucherInputs[shopId] ?? '').trim().toUpperCase();
    setShopVouchers((prev) => {
      const next = { ...prev };
      if (!typed) {
        delete next[shopId];
      } else {
        next[shopId] = typed;
        saveCollectedShopVoucher(shopId, typed);
      }
      return next;
    });
  }

  async function handleSubmitCheckout() {
    if (!addressReady || editingAddress) {
      setSubmitError(
        'Vui lòng điền đầy đủ Họ tên, Số điện thoại, Tỉnh/Thành và Địa chỉ nhận hàng.',
      );
      return;
    }
    if (!quotesReady || submitting) return;

    setSubmitting(true);
    setSubmitError(null);
    setFailedAllShops([]);
    try {
      const activeShopVouchers: Record<string, string> = {};
      for (const [sId, vCode] of Object.entries(shopVouchers)) {
        const clean = vCode.trim().toUpperCase();
        if (clean) activeShopVouchers[sId] = clean;
      }
      const resp = await checkoutOrders(token, {
        idempotencyKey,
        paymentMethod,
        shippingAddress: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          addressLine: addressLine.trim(),
          province: province.trim(),
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        },
        shopChannels,
        shopVouchers: activeShopVouchers,
        platformVoucherCode:
          selectedPlatformVoucherCode.trim() && platformVoucherEval.eligible
            ? selectedPlatformVoucherCode.trim().toUpperCase()
            : selectedPlatformVoucherCode.trim() && !selectedPlatformVoucher
              ? selectedPlatformVoucherCode.trim().toUpperCase()
              : undefined,
        buyNow,
        expectedCartItems: buyNow ? undefined : selectedGroups.flatMap((group) =>
          group.selectedItems.map(({ variantId, quantity }) => ({ variantId, quantity })),
        ),
      });
      setResult(resp);
      onOrdersCompleted();
    } catch (err) {
      const e = err as Error & {
        failedShops?: Array<{ shopId: string; shopName: string; reason: string }>;
      };
      setSubmitError(e.message || 'Đặt hàng thất bại.');
      if (e.failedShops) setFailedAllShops(e.failedShops);
      onOrdersCompleted();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSimulateVnpay(outcome: 'SUCCESS' | 'FAILED') {
    if (!result) return;
    setVnpaySimBusy(true);
    setVnpayNotice(null);
    try {
      const simRes = await simulateCheckoutSessionVnpay(
        token,
        result.checkoutSession.id,
        outcome,
      );
      setResult((prev) =>
        prev
          ? {
              ...prev,
              checkoutSession: {
                ...prev.checkoutSession,
                paymentStatus: simRes.paymentStatus,
                vnpTransactionNo: simRes.transactionNo,
              },
              orders: prev.orders.map((o) => ({
                ...o,
                paymentStatus: simRes.paymentStatus,
              })),
            }
          : null,
      );
      setVnpayNotice(
        simRes.paid
          ? `VNPay đã xác nhận thanh toán thành công (Mã GD ${simRes.transactionNo}). Chủ shop đã có thể xác nhận đơn!`
          : 'Giao dịch VNPay đã hủy. Đơn vẫn được giữ nguyên ở trạng thái chờ thanh toán để bạn thử lại.',
      );
      onOrdersCompleted();
    } catch (err) {
      setVnpayNotice(
        err instanceof Error ? err.message : 'Lỗi xử lý thanh toán VNPay.',
      );
    } finally {
      setVnpaySimBusy(false);
    }
  }

  return (
    <section className="purchase-checkout" aria-label="Thông tin thanh toán">
        {result ? (
          <div className="checkout-result-panel">
            {/* Partial out-of-stock handling (`D-014`) */}
            {result.failedShops.length > 0 && (
              <div className="buyer-inline-notice is-warn" role="alert">
                <WarningCircle size={18} weight="fill" aria-hidden="true" />
                <div>
                  <strong>
                    Chưa thể tạo đơn cho {result.failedShops.length} gian hàng
                  </strong>
                  <ul className="checkout-failed-list">
                    {result.failedShops.map((fs) => (
                      <li key={fs.shopId}>
                        <strong>{fs.shopName}:</strong> {fs.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="checkout-success-banner">
              <CheckCircle size={22} weight="fill" aria-hidden="true" />
              <div>
                <strong>
                  Đã tạo {result.orders.length} đơn hàng
                </strong>
                <span>
                  Mã phiên thanh toán:{' '}
                  <code className="sku-mono">{result.checkoutSession.id}</code>
                </span>
              </div>
            </div>

            <div className="checkout-created-orders">
              {result.orders.map((ord) => (
                <div key={ord.id} className="checkout-created-card">
                  <div className="checkout-created-top">
                    <div>
                      <strong>{ord.orderCode}</strong>
                      <span> · {ord.shopName}</span>
                    </div>
                    <span
                      className={`pay-status-pill ${
                        ord.paymentStatus === 'PAID' ? 'is-paid' : 'is-unpaid'
                      }`}
                    >
                      {ord.paymentMethod === 'COD'
                        ? 'COD (Trả khi nhận)'
                        : ord.paymentStatus === 'PAID'
                          ? `${PAYMENT_METHOD_LABELS[ord.paymentMethod]} · Đã thanh toán`
                          : `${PAYMENT_METHOD_LABELS[ord.paymentMethod]} · Chờ thanh toán`}
                    </span>
                  </div>
                  <div className="checkout-created-meta">
                    <span>
                      Kênh:{' '}
                      {ord.shippingChannel === 'EXPRESS_2H'
                        ? `Hỏa tốc 2h (${ord.distanceKm} km)`
                        : 'SPX Tiêu chuẩn'}
                    </span>
                    <span>
                      {ord.voucherDiscount && ord.voucherDiscount > 0 ? (
                        <span className="checkout-voucher-applied-tag">
                          Mã {ord.voucherCode}: -{formatVnd(ord.voucherDiscount)} ·{' '}
                        </span>
                      ) : null}
                      Tổng đơn: <strong>{formatVnd(ord.grandTotal)}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {result.checkoutSession.paymentMethod === 'SEPAY_SANDBOX' && token && (
              <SepayCheckoutPanel checkout={result} token={token} onStatusChange={setResult} />
            )}

            {result.checkoutSession.paymentMethod === 'VNPAY_SANDBOX' && (
              <div className="vnpay-sandbox-box">
                <div className="vnpay-head">
                  <CreditCard size={20} weight="duotone" aria-hidden="true" />
                  <div>
                    <strong>
                      Cổng thanh toán VNPay (Mã GD{' '}
                      {result.checkoutSession.vnpTxnRef})
                    </strong>
                    <span>
                      Tổng thanh toán:{' '}
                      <strong>
                        {formatVnd(result.checkoutSession.totalPayableAmount)}
                      </strong>{' '}
                      · Trạng thái:{' '}
                      <code>
                        {result.checkoutSession.paymentStatus === 'PAID'
                          ? 'Đã thanh toán'
                          : 'Chờ thanh toán'}
                      </code>
                    </span>
                  </div>
                </div>

                {vnpayNotice && (
                  <div className="buyer-inline-notice is-info" role="status">
                    <CheckCircle size={16} weight="fill" aria-hidden="true" />
                    <span>{vnpayNotice}</span>
                  </div>
                )}

                {result.checkoutSession.paymentStatus !== 'PAID' && (
                  <div className="vnpay-action-row">
                    {result.paymentUrl && (
                      <a
                        href={result.paymentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline"
                      >
                        <ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
                        <span>Mở cổng thanh toán VNPay</span>
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn-vnpay-ok"
                      disabled={vnpaySimBusy}
                      onClick={() => void handleSimulateVnpay('SUCCESS')}
                    >
                      <CheckCircle size={16} weight="fill" aria-hidden="true" />
                      <span>Xác nhận Thanh toán Thành công</span>
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      disabled={vnpaySimBusy}
                      onClick={() => void handleSimulateVnpay('FAILED')}
                    >
                      <WarningCircle size={16} weight="fill" aria-hidden="true" />
                      <span>Hủy giao dịch (Giữ đơn chờ thanh toán)</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="checkout-result-actions">
              <button
                type="button"
                className="btn-primary-accent"
                onClick={onNavigateOrders}
              >
                <span>Xem đơn hàng</span>
                <ArrowRight size={17} weight="bold" aria-hidden="true" />
              </button>
              <button type="button" className="btn-outline" onClick={onClose}>
                Về giỏ hàng
              </button>
            </div>
          </div>
        ) : selectedGroups.length === 0 ? (
          <div className="purchase-empty">
            <Package size={32} weight="duotone" aria-hidden="true" />
            <h2>Bạn chưa chọn sản phẩm</h2>
            <p>Chọn sản phẩm trong giỏ để tiếp tục thanh toán.</p>
            <button className="btn-primary-accent" type="button" onClick={onClose}>Về giỏ hàng</button>
          </div>
        ) : (
          <div className="checkout-grid">
            <div className="checkout-main-col">
              <nav className="purchase-steps" aria-label="Các bước thanh toán">
                <ol>
                  {CHECKOUT_STEPS.map(({ id, label, icon: Icon }, index) => (
                    <li key={id}>
                      <a href={`#${id}`} aria-current={index === activeStep ? 'step' : undefined}
                        data-complete={index < activeStep ? '' : undefined}>
                        {index < activeStep
                          ? <Check size="1.15em" weight="bold" aria-hidden="true" />
                          : <Icon size="1.15em" weight="duotone" aria-hidden="true" />}
                        {label}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
              {/* Step 1: Goong Place Autocomplete & GPS Address */}
              <section className="checkout-section-card" id="checkout-address" aria-labelledby="checkout-address-title">
                <div className="checkout-section-title">
                  <MapPin size="1.2em" weight="duotone" aria-hidden="true" />
                  <Heading level={2} id="checkout-address-title">Địa chỉ nhận hàng</Heading>
                  {addressConfirmed && <span className="purchase-address-confirmed"><Check size="1em" aria-hidden="true" /> Đã xác nhận</span>}
                </div>
                {!editingAddress ? (
                  <div className="purchase-address">
                    <div>
                      <strong>{fullName} <span>{phone}</span></strong>
                      <p>{addressLine}{addressLine.includes(province) ? '' : ', ' + province}</p>
                    </div>
                    <button type="button" className="purchase-text-btn" onClick={() => setEditingAddress(true)}>
                      Thay đổi
                    </button>
                  </div>
                ) : (
                  <div className="purchase-address-edit">

                <div className="checkout-fields-2col">
                  <div className="buyer-field">
                    <label htmlFor="checkout-fullname">Họ tên người nhận</label>
                    <input
                      id="checkout-fullname"
                      type="text"
                      value={fullName}
                      autoComplete="shipping name"
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="buyer-field">
                    <label htmlFor="checkout-phone">Số điện thoại</label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={phone}
                      placeholder="Ví dụ 0901234567"
                      autoComplete="shipping tel"
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="buyer-field">
                  <label htmlFor="checkout-place-search">
                    Tìm nhanh địa chỉ trên bản đồ
                  </label>
                  <div className="goong-search-row">
                    <div className="goong-input-wrap">
                      <MagnifyingGlass size={16} aria-hidden="true" />
                      <input
                        id="checkout-place-search"
                        type="search"
                        value={placeQuery}
                        onChange={(e) => setPlaceQuery(e.target.value)}
                        placeholder="Nhập tên đường, hẻm, quận, trường đại học..."
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-gps"
                      disabled={gpsLoading}
                      onClick={handleUseBrowserGps}
                    >
                      <Crosshair size={16} weight="bold" aria-hidden="true" />
                      <span>
                        {gpsLoading ? 'Đang định vị...' : 'Dùng vị trí của tôi'}
                      </span>
                    </button>
                  </div>

                  {searchingPlaces && (
                    <span className="goong-hint">Đang tìm gợi ý địa chỉ...</span>
                  )}
                  {predictions.length > 0 && (
                    <ul className="goong-dropdown" role="listbox">
                      {predictions.map((pred) => (
                        <li key={pred.placeId}>
                          <button
                            type="button"
                            className="goong-option-btn"
                            onClick={() => void handleSelectPrediction(pred)}
                          >
                            <MapPin size={15} weight="fill" aria-hidden="true" />
                            <div>
                              <strong>{pred.mainText}</strong>
                              <small>
                                {pred.secondaryText || pred.description} ·{' '}
                                {placeSource === 'GOONG' ? 'Bản đồ trực tuyến' : 'Gợi ý nhanh'}
                              </small>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Preset location chips for rapid multi-zone & >25km demo testing */}
                {isDemoBuyer && <div className="preset-chips-row" aria-label="Địa chỉ dùng thử">
                  {DEMO_LOCATION_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`preset-chip ${
                        addressLine === preset.addressLine ? 'is-active' : ''
                      }`}
                      onClick={() => applyPreset(preset)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>}

                <div className="checkout-fields-2col">
                  <div className="buyer-field">
                    <label htmlFor="checkout-province">Tỉnh / Thành phố</label>
                    <select
                      id="checkout-province"
                      value={province}
                      onChange={(e) => {
                        setProvince(e.target.value);
                        setCoords(null);
                      }}
                    >
                      <option value="" disabled>Chọn tỉnh hoặc thành phố</option>
                      {VN_PROVINCE_OPTIONS.map((prov) => (
                        <option key={prov} value={prov}>
                          {prov}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="buyer-field">
                    <label htmlFor="checkout-addressline">
                      Số nhà, tên đường, phường/xã
                    </label>
                    <input
                      id="checkout-addressline"
                      type="text"
                      value={addressLine}
                      placeholder="Nhập địa chỉ nhận hàng"
                      autoComplete="shipping street-address"
                      onChange={(e) => {
                        setAddressLine(e.target.value);
                        setCoords(null);
                      }}
                      required
                    />
                  </div>
                </div>

                {gpsStatus && (
                  <div className="goong-coord-pill">
                    <MapPin size={14} weight="fill" aria-hidden="true" />
                    <span>{gpsStatus}</span>
                  </div>
                )}

                {addressError && <p className="buyer-inline-notice is-error" role="alert">{addressError}</p>}
                <button type="button" className="btn-primary-accent purchase-address-save" onClick={saveAddress}>
                  Xác nhận địa chỉ
                </button>
                  </div>
                )}
                {quotesReady && coords && (
                  <details className="purchase-map" onToggle={(event) => setShowMap(event.currentTarget.open)}>
                    <summary>
                      <span className="purchase-map-icon"><MapPin size={19} aria-hidden="true" /></span>
                      <span className="purchase-map-heading">
                        <strong>Bản đồ giao hàng</strong>
                        <span>{quotes.length} gian hàng gửi đến {province || 'địa chỉ đã chọn'}</span>
                      </span>
                      <CaretDown className="purchase-map-caret" size={16} aria-hidden="true" />
                    </summary>
                    {showMap && (
                      <Suspense fallback={<div className="checkout-route-loading" role="status">Đang tải bản đồ…</div>}>
                        <CheckoutRouteMap quotes={quotes} destination={{ lat: coords.lat, lng: coords.lng, province }} />
                      </Suspense>
                    )}
                  </details>
                )}
              </section>

              {/* Step 2: Per-shop Shipping Channels (Shopee 2-Channel) */}
              <section className="checkout-section-card" id="checkout-delivery" aria-labelledby="checkout-delivery-title">
                <div className="checkout-section-title">
                  <Truck size="1.2em" weight="duotone" aria-hidden="true" />
                  <Heading level={2} id="checkout-delivery-title">Sản phẩm và vận chuyển</Heading>
                </div>

                {quoting && (
                  <p className="goong-hint" role="status">
                    Đang tính phí vận chuyển…
                  </p>
                )}

                {quoteError && !quoting && !quotesReady && (
                  <div className="buyer-inline-notice is-error" role="alert">
                    Chưa tính được phí vận chuyển.
                    <button className="purchase-text-btn" type="button" onClick={() => void loadQuotes()}>Thử lại</button>
                  </div>
                )}
                <div className="checkout-shop-list">
                  {selectedGroups.map((group) => {
                    const quote = quotesReady ? quotes.find((q) => q.shopId === group.shopId) : undefined;
                    const selectedChannel = shopChannels[group.shopId] || 'STANDARD';
                    const expressEligible = Boolean(
                      quote?.channels.EXPRESS_2H.eligible,
                    );

                    return (
                      <div key={group.shopId} className="checkout-shop-box">
                        <div className="checkout-shop-head">
                          <div className="checkout-shop-name">
                            <Storefront size={16} weight="duotone" aria-hidden="true" />
                            <strong>{group.shopName}</strong>
                          </div>
                          {quote && (
                            <span className="zone-pill">
                              {ZONE_LABELS[quote.shippingZone] || quote.shippingZone} ·{' '}
                              {quote.distanceKm} km · Khối lượng tính cước {quote.billableWeightGrams} g
                            </span>
                          )}
                        </div>

                        <ul className="checkout-mini-items">
                          {group.selectedItems.map((item) => (
                            <li key={item.variantId}>
                              {item.imageUrl ? <img src={item.imageUrl} alt="" /> : <Package size={26} aria-hidden="true" />}
                              <div className="purchase-item-name">
                                <Link to={'/products/' + encodeURIComponent(item.productId)}>{item.productName}</Link>
                                <small>{Object.values(item.attributes).join(' · ') || item.skuCode}</small>
                              </div>
                              <span className="purchase-item-quantity">{formatVnd(item.unitSellingPrice)} × {item.quantity}</span>
                              <strong>{formatVnd(item.lineTotal)}</strong>
                            </li>
                          ))}
                        </ul>

                        {quote && (
                          <div className="shipping-channel-grid" role="group" aria-label={'Vận chuyển từ ' + group.shopName}>
                            <label
                              className={`shipping-option-card ${
                                selectedChannel === 'STANDARD' ? 'is-selected' : ''
                              }`}
                            >
                              <input
                                type="radio"
                                name={`ship-${group.shopId}`}
                                checked={selectedChannel === 'STANDARD'}
                                onChange={() =>
                                  setShopChannels((prev) => ({
                                    ...prev,
                                    [group.shopId]: 'STANDARD',
                                  }))
                                }
                              />
                              <div className="shipping-option-body">
                                <div className="shipping-option-top">
                                  <strong>
                                    <Package size={15} weight="duotone" aria-hidden="true" />
                                    Giao tiêu chuẩn
                                  </strong>
                                  <span>{formatVnd(quote.channels.STANDARD.fee)}</span>
                                </div>
                                <small>
                                  Dự kiến {quote.channels.STANDARD.estimatedDays} ·
                                  Kho {quote.pickupAddress.province}
                                </small>
                              </div>
                            </label>

                            <label
                              className={`shipping-option-card ${
                                selectedChannel === 'EXPRESS_2H' ? 'is-selected' : ''
                              } ${!expressEligible ? 'is-disabled' : ''}`}
                            >
                              <input
                                type="radio"
                                name={`ship-${group.shopId}`}
                                disabled={!expressEligible}
                                checked={
                                  expressEligible && selectedChannel === 'EXPRESS_2H'
                                }
                                onChange={() =>
                                  setShopChannels((prev) => ({
                                    ...prev,
                                    [group.shopId]: 'EXPRESS_2H',
                                  }))
                                }
                              />
                              <div className="shipping-option-body">
                                <div className="shipping-option-top">
                                  <strong>
                                    {expressEligible ? (
                                      <Lightning size={15} weight="fill" aria-hidden="true" />
                                    ) : (
                                      <Lock size={15} weight="fill" aria-hidden="true" />
                                    )}
                                    Giao hỏa tốc 2 giờ
                                  </strong>
                                  <span>
                                    {expressEligible && quote.channels.EXPRESS_2H.fee !== null
                                      ? formatVnd(quote.channels.EXPRESS_2H.fee)
                                      : 'Không khả dụng'}
                                  </span>
                                </div>
                                <small>
                                  {expressEligible
                                    ? `${quote.distanceKm} km · ~${quote.durationMinutes} phút (${quote.routeSource === 'GOONG' ? 'Tuyến đường thực tế' : 'Ước tính khoảng cách'})`
                                    : quote.channels.EXPRESS_2H.ineligibleReason}
                                </small>
                              </div>
                            </label>
                          </div>
                        )}

                        {/* Shop Voucher Selector & Manual Code Input */}
                        <div className="checkout-voucher-box">
                          <div className="checkout-voucher-head">
                            <span className="checkout-voucher-label">
                              <Ticket size={15} weight="duotone" aria-hidden="true" />
                              <strong>Voucher của Shop</strong>
                            </span>
                            {perShopDiscountMap[group.shopId] ? (
                              <span className="checkout-voucher-saving">
                                Đã giảm -{formatVnd(perShopDiscountMap[group.shopId])}
                              </span>
                            ) : shopVouchers[group.shopId] ? (
                              <span className="checkout-voucher-pending">
                                Mã {shopVouchers[group.shopId]} sẽ kiểm tra khi đặt đơn
                              </span>
                            ) : null}
                          </div>

                          {(group.availableVouchers ?? []).length > 0 && (
                            <div className="checkout-voucher-chips">
                              {(group.availableVouchers ?? []).map((v) => {
                                const codeUpper = v.code.toUpperCase();
                                const isChosen = shopVouchers[group.shopId] === codeUpper;
                                const evalRes = computeClientVoucherDiscount(
                                  v,
                                  group.selectedSubtotal,
                                );
                                const badgeLabel =
                                  v.discountType === 'PERCENT'
                                    ? `Giảm ${v.discountValue}%${
                                        v.maxDiscount
                                          ? ` (tối đa ${formatVnd(v.maxDiscount)})`
                                          : ''
                                      }`
                                    : `Giảm ${formatVnd(v.discountValue)}`;

                                return (
                                  <button
                                    key={codeUpper}
                                    type="button"
                                    disabled={!evalRes.eligible}
                                    className={`checkout-voucher-chip ${
                                      isChosen ? 'is-selected' : ''
                                    } ${!evalRes.eligible ? 'is-disabled' : ''}`}
                                    onClick={() =>
                                      handleToggleVoucherChip(group.shopId, codeUpper)
                                    }
                                  >
                                    <div className="checkout-voucher-chip-top">
                                      <code>{codeUpper}</code>
                                      <span>{badgeLabel}</span>
                                    </div>
                                    <small>
                                      {evalRes.eligible
                                        ? `Tiết kiệm ${formatVnd(evalRes.discount)}`
                                        : evalRes.reason}
                                    </small>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="checkout-voucher-input-row">
                            <input
                              type="text"
                              aria-label={`Mã voucher của ${group.shopName}`}
                              placeholder="Nhập mã voucher của shop"
                              value={voucherInputs[group.shopId] ?? ''}
                              onChange={(e) =>
                                setVoucherInputs((prev) => ({
                                  ...prev,
                                  [group.shopId]: e.target.value.toUpperCase(),
                                }))
                              }
                            />
                            {shopVouchers[group.shopId] ? (
                              <button
                                type="button"
                                className="btn-outline is-compact"
                                onClick={() => {
                                  setVoucherInputs((prev) => ({
                                    ...prev,
                                    [group.shopId]: '',
                                  }));
                                  setShopVouchers((prev) => {
                                    const next = { ...prev };
                                    delete next[group.shopId];
                                    return next;
                                  });
                                }}
                              >
                                Gỡ mã
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-outline is-compact"
                                disabled={!(voucherInputs[group.shopId] ?? '').trim()}
                                onClick={() => handleApplyTypedVoucher(group.shopId)}
                              >
                                Áp dụng
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Step 2.5: Stackable Platform & Co-Funded Vouchers (Shopee-style stacking) */}
              <section className="checkout-section-card">
                <div className="checkout-section-title">
                  <Ticket size="1.2em" weight="duotone" aria-hidden="true" />
                  <Heading level={2}>Voucher toàn sàn</Heading>
                </div>
                <p className="purchase-section-note">
                  Có thể dùng một mã toàn sàn cùng voucher của gian hàng.
                </p>

                {platformVouchers.length > 0 && (
                  <div className="checkout-voucher-chips" style={{ marginBottom: 10 }}>
                    {platformVouchers.map((v) => {
                      const codeUpper = v.code.toUpperCase();
                      const isChosen = selectedPlatformVoucherCode === codeUpper;
                      const evalRes = computePlatformVoucherClientDiscount(
                        v,
                        subtotalAfterShopVoucher,
                        cartCategories,
                      );
                      const fundTag =
                        v.fundingType === 'PLATFORM_100'
                          ? 'Sàn 100%'
                          : `Co-Fund ${v.platformSharePct}/${v.sellerSharePct}`;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={!evalRes.eligible}
                          className={`checkout-voucher-chip ${isChosen ? 'is-selected' : ''} ${!evalRes.eligible ? 'is-disabled' : ''}`}
                          onClick={() => {
                            if (isChosen) {
                              setSelectedPlatformVoucherCode('');
                              setPlatformVoucherInput('');
                            } else {
                              setSelectedPlatformVoucherCode(codeUpper);
                              setPlatformVoucherInput(codeUpper);
                            }
                          }}
                        >
                          <div className="checkout-voucher-chip-top">
                            <code>{codeUpper}</code>
                            <span>{fundTag} · {v.title}</span>
                          </div>
                          <small>
                            {evalRes.eligible
                              ? `Tiết kiệm thêm ${formatVnd(evalRes.discount)}`
                              : evalRes.reason}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="checkout-voucher-input-row">
                  <input
                    type="text"
                    aria-label="Mã voucher toàn sàn"
                    placeholder="Nhập mã voucher toàn sàn"
                    value={platformVoucherInput}
                    onChange={(e) => setPlatformVoucherInput(e.target.value.toUpperCase())}
                  />
                  {selectedPlatformVoucherCode ? (
                    <button
                      type="button"
                      className="btn-outline is-compact"
                      onClick={() => {
                        setSelectedPlatformVoucherCode('');
                        setPlatformVoucherInput('');
                      }}
                    >
                      Gỡ mã sàn
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-outline is-compact"
                      disabled={!platformVoucherInput.trim()}
                      onClick={() => setSelectedPlatformVoucherCode(platformVoucherInput.trim().toUpperCase())}
                    >
                      Áp dụng
                    </button>
                  )}
                </div>
              </section>

              {/* Step 3: Payment Method */}
              <section className="checkout-section-card" id="payment-methods" aria-labelledby="checkout-payment-title">
                <div className="checkout-section-title">
                  <CreditCard size="1.2em" weight="duotone" aria-hidden="true" />
                  <Heading level={2} id="checkout-payment-title">Phương thức thanh toán</Heading>
                </div>

                <div className="shipping-channel-grid">
                  <label
                    className={`shipping-option-card ${
                      paymentMethod === 'COD' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-method"
                      checked={paymentMethod === 'COD'}
                      onChange={() => setPaymentMethod('COD')}
                    />
                    <div className="shipping-option-body">
                      <div className="shipping-option-top">
                        <strong>
                          <Money size={16} weight="duotone" aria-hidden="true" />
                          Thanh toán khi nhận hàng
                        </strong>
                      </div>
                      <small>Trả tiền mặt khi nhận từng kiện hàng.</small>
                    </div>
                  </label>

                  <label
                    className={`shipping-option-card ${
                      paymentMethod === 'VNPAY_SANDBOX' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-method"
                      checked={paymentMethod === 'VNPAY_SANDBOX'}
                      onChange={() => setPaymentMethod('VNPAY_SANDBOX')}
                    />
                    <div className="shipping-option-body">
                      <div className="shipping-option-top">
                        <strong>
                          <CreditCard size={16} weight="duotone" aria-hidden="true" />
                          VNPay thử nghiệm
                        </strong>
                      </div>
                      <small>
                        Dùng để thử luồng thanh toán trực tuyến.
                      </small>
                    </div>
                  </label>
                  {sepayAvailable && (
                    <label className={`shipping-option-card ${paymentMethod === 'SEPAY_SANDBOX' ? 'is-selected' : ''}`}>
                      <input type="radio" name="payment-method" checked={paymentMethod === 'SEPAY_SANDBOX'}
                        onChange={() => setPaymentMethod('SEPAY_SANDBOX')} />
                      <div className="shipping-option-body">
                        <div className="shipping-option-top">
                          <strong><QrCode size={16} aria-hidden="true" /> SePay</strong>
                        </div>
                        <small>Quét mã QR để chuyển khoản.</small>
                      </div>
                    </label>
                  )}
                </div>
              </section>
            </div>

            {/* Right Sticky Summary */}
            <aside className="checkout-summary-col" aria-labelledby="checkout-summary-title">
              <div className="checkout-summary-card">
                <div className="checkout-section-title purchase-summary-title">
                  <Receipt size="1.2em" weight="duotone" aria-hidden="true" />
                  <Heading level={2} id="checkout-summary-title">Chi tiết thanh toán</Heading>
                </div>

                <div className="summary-lines">
                  <div className="summary-line">
                    <span>Số đơn hàng</span>
                    <strong>{selectedGroups.length} đơn</strong>
                  </div>
                  <div className="summary-line">
                    <span>Tổng tiền hàng</span>
                    <strong>{formatVnd(totalGoods)}</strong>
                  </div>
                  <div className="summary-line">
                    <span>Tổng phí vận chuyển</span>
                    <strong>{quotesReady ? formatVnd(totalShipping) : quoting ? 'Đang tính…' : 'Chưa tính'}</strong>
                  </div>
                  {totalVoucherDiscount > 0 && (
                    <div className="summary-line is-discount">
                      <span>Voucher giảm giá từ Shop</span>
                      <strong>-{formatVnd(totalVoucherDiscount)}</strong>
                    </div>
                  )}
                  {totalPlatformDiscount > 0 && (
                    <div className="summary-line is-discount">
                      <span>Voucher Toàn Sàn ({selectedPlatformVoucherCode})</span>
                      <strong>-{formatVnd(totalPlatformDiscount)}</strong>
                    </div>
                  )}
                  <div className="summary-line">
                    <span>Thanh toán</span>
                    <a className="purchase-text-btn" href="#payment-methods">
                      {paymentLabel}
                    </a>
                  </div>
                  <div className="purchase-total-panel" role="status">
                    <div className="summary-total">
                      <span>{totalLabel}</span>
                      <strong>{formatVnd(grandTotal)}</strong>
                    </div>
                    {summaryHint && <p className="summary-footnote">{summaryHint}</p>}
                  </div>
                </div>

                {submitError && (
                  <div className="buyer-inline-notice is-error" role="alert">
                    <WarningCircle size={16} weight="fill" aria-hidden="true" />
                    <div>
                      <strong>{submitError}</strong>
                      {failedAllShops.length > 0 && (
                        <ul className="checkout-failed-list">
                          {failedAllShops.map((fs) => (
                            <li key={fs.shopId}>
                              <strong>{fs.shopName}:</strong> {fs.reason}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Link
                          to="/orders"
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: 'var(--brand-rose)',
                            textDecoration: 'underline',
                          }}
                        >
                          Xem đơn mua
                        </Link>
                      </div>
                    </div>
                  </div>
                )}

                <div className="purchase-place-order">
                  <div className="purchase-mobile-total" aria-hidden="true">
                    <span>{totalLabel}</span>
                    <strong>{formatVnd(grandTotal)}</strong>
                  </div>
                  <button
                    type="button"
                    className="btn-primary-accent is-full"
                    disabled={submitting || (addressConfirmed && !quotesReady && (quoting || !quoteError))}
                    onClick={handleCheckoutAction}
                  >
                    <span>{checkoutAction}</span>
                    <ArrowRight size="1em" weight="bold" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
    </section>
  );
}
