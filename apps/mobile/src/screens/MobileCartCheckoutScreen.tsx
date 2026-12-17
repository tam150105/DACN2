import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { formatVnd } from '../services/catalogApi';
import {
  autocompletePlacesMobile,
  BuyerAuthSession,
  BuyerCartResponseDto,
  checkoutOrdersMobile,
  CheckoutResponseDto,
  fetchShippingQuoteMobile,
  geocodePlaceMobile,
  MOBILE_LOCATION_PRESETS,
  PaymentMethod,
  PlacePredictionDto,
  removeCartItemMobile,
  ShippingChannel,
  ShopShippingQuoteDto,
  simulateVnpayMobile,
  updateCartItemMobile,
} from '../services/orderApi';

interface MobileCartCheckoutScreenProps {
  session: BuyerAuthSession | null;
  cart: BuyerCartResponseDto | null;
  loadingCart: boolean;
  onRefreshCart: () => Promise<void>;
  onCartUpdated: (cart: BuyerCartResponseDto) => void;
  onRequireLogin: () => void;
  onGoToOrders: () => void;
}

const ZONE_LABELS: Record<string, string> = {
  SAME_PROVINCE: 'Nội tỉnh',
  SAME_REGION: 'Nội miền',
  INTER_REGION: 'Liên miền',
};

export function MobileCartCheckoutScreen({
  session,
  cart,
  loadingCart,
  onRefreshCart,
  onCartUpdated,
  onRequireLogin,
  onGoToOrders,
}: MobileCartCheckoutScreenProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'result'>('cart');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Checkout state
  const [fullName, setFullName] = useState(
    session?.user.fullName || 'Người mua hàng Demo',
  );
  const [phone, setPhone] = useState('0905111003');
  const [addressLine, setAddressLine] = useState(
    MOBILE_LOCATION_PRESETS[0].addressLine,
  );
  const [province, setProvince] = useState(MOBILE_LOCATION_PRESETS[0].province);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>({
    lat: MOBILE_LOCATION_PRESETS[0].lat,
    lng: MOBILE_LOCATION_PRESETS[0].lng,
  });

  const [placeQuery, setPlaceQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePredictionDto[]>([]);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<ShopShippingQuoteDto[]>([]);
  const [quoting, setQuoting] = useState(false);
  const [shopChannels, setShopChannels] = useState<
    Record<string, ShippingChannel>
  >({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutResult, setCheckoutResult] =
    useState<CheckoutResponseDto | null>(null);
  const [vnpayBusy, setVnpayBusy] = useState(false);
  const [vnpayMsg, setVnpayMsg] = useState<string | null>(null);

  useEffect(() => {
    if (session?.user.fullName) {
      setFullName(session.user.fullName);
    }
  }, [session?.user.fullName]);

  const selectedGroups = useMemo(() => {
    if (!cart) return [];
    return cart.shopGroups
      .map((g) => ({
        ...g,
        selectedItems: g.items.filter((i) => i.selected),
      }))
      .filter((g) => g.selectedItems.length > 0);
  }, [cart]);

  // Debounced Goong Place Autocomplete
  useEffect(() => {
    if (step !== 'checkout') return;
    const trimmed = placeQuery.trim();
    if (!trimmed) {
      setPredictions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void autocompletePlacesMobile(trimmed)
        .then((res) => {
          if (!cancelled) setPredictions(res.predictions);
        })
        .catch(() => {
          if (!cancelled) setPredictions([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [step, placeQuery]);

  const loadShippingQuotes = useCallback(async () => {
    if (step !== 'checkout' || selectedGroups.length === 0 || !province.trim()) {
      return;
    }
    setQuoting(true);
    try {
      const resp = await fetchShippingQuoteMobile({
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
      setQuotes(resp.quotes);
      setShopChannels((prev) => {
        const next = { ...prev };
        for (const q of resp.quotes) {
          if (next[q.shopId] === 'EXPRESS_2H' && !q.channels.EXPRESS_2H.eligible) {
            next[q.shopId] = 'STANDARD';
          } else if (!next[q.shopId]) {
            next[q.shopId] = 'STANDARD';
          }
        }
        return next;
      });
    } catch {
      setQuotes([]);
    } finally {
      setQuoting(false);
    }
  }, [step, selectedGroups, province, addressLine, coords]);

  useEffect(() => {
    void loadShippingQuotes();
  }, [loadShippingQuotes]);

  if (!session) {
    return (
      <View style={styles.centerCardWrap}>
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="cart-outline" size={30} color="#E11D48" />
          </View>
          <Text style={styles.emptyTitle}>Đăng nhập Giỏ hàng Đa shop</Text>
          <Text style={styles.emptySub}>
            Giỏ hàng được đồng bộ trực tiếp qua MongoDB Atlas giữa App Mobile và
            Website DACN2.
          </Text>
          <Pressable
            onPress={onRequireLogin}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressedBtn,
            ]}
          >
            <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Đăng nhập Người mua</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  async function handleToggleItemSelected(variantId: string, current: boolean) {
    if (!session) return;
    setBusyKey(variantId);
    setError(null);
    try {
      const updated = await updateCartItemMobile(session.accessToken, variantId, {
        selected: !current,
      });
      onCartUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi cập nhật giỏ hàng.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleChangeQty(
    variantId: string,
    nextQty: number,
    maxStock: number,
  ) {
    if (!session || nextQty < 1) return;
    if (nextQty > maxStock) {
      setError(`Sản phẩm này chỉ còn ${maxStock} trong kho.`);
      return;
    }
    setBusyKey(variantId);
    setError(null);
    try {
      const updated = await updateCartItemMobile(session.accessToken, variantId, {
        quantity: nextQty,
      });
      onCartUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi đổi số lượng.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveItem(variantId: string) {
    if (!session) return;
    setBusyKey(variantId);
    setError(null);
    try {
      const updated = await removeCartItemMobile(session.accessToken, variantId);
      onCartUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xóa sản phẩm.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUseDeviceGps() {
    setGpsLoading(true);
    setGpsStatus('Đang xin quyền & định vị GPS thiết bị...');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGpsStatus(
          'Quyền vị trí bị từ chối. Vui lòng chọn địa chỉ mẫu bên dưới.',
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = pos.coords;
      const geo = await geocodePlaceMobile({ lat: latitude, lng: longitude });
      setAddressLine(geo.addressLine);
      setProvince(geo.province);
      setCoords({ lat: geo.lat, lng: geo.lng });
      setGpsStatus(
        `GPS (${geo.source}): ${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)} · ${geo.province}`,
      );
    } catch (err) {
      setGpsStatus(
        err instanceof Error
          ? `Không lấy được GPS (${err.message}). Dùng địa chỉ gợi ý bên dưới.`
          : 'Không lấy được vị trí thiết bị.',
      );
    } finally {
      setGpsLoading(false);
    }
  }

  async function handleSelectPrediction(pred: PlacePredictionDto) {
    setPredictions([]);
    setPlaceQuery(pred.description);
    try {
      const geo = await geocodePlaceMobile({ placeId: pred.placeId });
      setAddressLine(geo.addressLine || pred.description);
      setProvince(geo.province || pred.province || 'Đà Nẵng');
      setCoords({ lat: geo.lat, lng: geo.lng });
      setGpsStatus(
        `Đã chọn: ${geo.province} (${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)})`,
      );
    } catch {
      setAddressLine(pred.description);
      if (pred.province) setProvince(pred.province);
    }
  }

  const totalGoods = selectedGroups.reduce(
    (sum, g) => sum + g.selectedSubtotal,
    0,
  );
  const totalShipping = quotes.reduce((sum, q) => {
    const ch = shopChannels[q.shopId] || 'STANDARD';
    const fee =
      ch === 'EXPRESS_2H' && q.channels.EXPRESS_2H.eligible
        ? (q.channels.EXPRESS_2H.fee ?? q.channels.STANDARD.fee)
        : q.channels.STANDARD.fee;
    return sum + fee;
  }, 0);

  async function handlePlaceOrder() {
    if (!session) return;
    if (!fullName.trim() || !phone.trim() || !addressLine.trim() || !province.trim()) {
      setError('Vui lòng nhập đầy đủ thông tin người nhận & địa chỉ.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setVnpayMsg(null);
    try {
      const res = await checkoutOrdersMobile(session.accessToken, {
        idempotencyKey: `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
      });
      setCheckoutResult(res);
      setStep('result');
      await onRefreshCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đặt hàng thất bại.');
      await onRefreshCart();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSimulateVnpay(outcome: 'SUCCESS' | 'FAILED') {
    if (!session || !checkoutResult) return;
    setVnpayBusy(true);
    setVnpayMsg(null);
    try {
      const sim = await simulateVnpayMobile(
        session.accessToken,
        checkoutResult.checkoutSession.id,
        outcome,
      );
      setCheckoutResult((prev) =>
        prev
          ? {
              ...prev,
              checkoutSession: {
                ...prev.checkoutSession,
                paymentStatus: sim.paymentStatus,
              },
              orders: prev.orders.map((o) => ({
                ...o,
                paymentStatus: sim.paymentStatus,
              })),
            }
          : null,
      );
      setVnpayMsg(
        sim.paid
          ? `Thanh toán VNPay thành công (GD ${sim.transactionNo}).`
          : 'Đã hủy thanh toán (Code 24) — đơn giữ trạng thái UNPAID để thử lại (D-021).',
      );
    } catch (err) {
      setVnpayMsg(err instanceof Error ? err.message : 'Lỗi VNPay Sandbox.');
    } finally {
      setVnpayBusy(false);
    }
  }

  if (step === 'result' && checkoutResult) {
    return (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerRow}>
          <Text style={styles.pageTitle}>Kết quả Đặt đơn Đa shop</Text>
          <Pressable
            onPress={() => {
              setStep('cart');
              setCheckoutResult(null);
            }}
            style={styles.outlineChip}
          >
            <Text style={styles.outlineChipText}>Về Giỏ hàng</Text>
          </Pressable>
        </View>

        {checkoutResult.failedShops.length > 0 && (
          <View style={styles.warnBanner}>
            <Ionicons name="warning" size={18} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={styles.warnTitle}>
                {checkoutResult.failedShops.length} shop thất bại do hết hàng (D-014)
              </Text>
              {checkoutResult.failedShops.map((fs) => (
                <Text key={fs.shopId} style={styles.warnText}>
                  • {fs.shopName}: {fs.reason}
                </Text>
              ))}
            </View>
          </View>
        )}

        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={22} color="#047857" />
          <View style={{ flex: 1 }}>
            <Text style={styles.successTitle}>
              Tách thành công {checkoutResult.orders.length} đơn hàng!
            </Text>
            <Text style={styles.successSub}>
              Phiên: {checkoutResult.checkoutSession.id}
            </Text>
          </View>
        </View>

        {checkoutResult.orders.map((ord) => (
          <View key={ord.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.orderCode}>{ord.orderCode}</Text>
              <Text style={styles.statusChip}>
                {ord.paymentMethod === 'COD'
                  ? 'COD'
                  : ord.paymentStatus === 'PAID'
                    ? 'VNPay Đã thanh toán'
                    : 'VNPay Chờ thanh toán'}
              </Text>
            </View>
            <Text style={styles.shopTitle}>{ord.shopName}</Text>
            <Text style={styles.metaText}>
              {ord.shippingChannel === 'EXPRESS_2H'
                ? `Hỏa tốc 2h (${ord.distanceKm} km)`
                : `SPX Tiêu chuẩn (${ord.distanceKm} km)`}
            </Text>
            <Text style={styles.priceText}>Tổng: {formatVnd(ord.grandTotal)}</Text>
          </View>
        ))}

        {checkoutResult.checkoutSession.paymentMethod === 'VNPAY_SANDBOX' && (
          <View style={styles.vnpayCard}>
            <Text style={styles.sectionTitle}>
              Cổng VNPay Sandbox ({checkoutResult.checkoutSession.paymentStatus})
            </Text>
            {vnpayMsg && <Text style={styles.infoMsg}>{vnpayMsg}</Text>}
            {checkoutResult.checkoutSession.paymentStatus !== 'PAID' && (
              <View style={{ gap: 8 }}>
                {checkoutResult.paymentUrl && (
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(checkoutResult.paymentUrl!)
                    }
                    style={styles.secondaryBtn}
                  >
                    <Ionicons name="open-outline" size={16} color="#09090B" />
                    <Text style={styles.secondaryBtnText}>
                      Mở cổng VNPay Sandbox chính thức
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  disabled={vnpayBusy}
                  onPress={() => void handleSimulateVnpay('SUCCESS')}
                  style={styles.successBtn}
                >
                  <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    Mô phỏng VNPay Thành công (00)
                  </Text>
                </Pressable>
                <Pressable
                  disabled={vnpayBusy}
                  onPress={() => void handleSimulateVnpay('FAILED')}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>
                    Mô phỏng Hủy / Lỗi (24 · Giữ UNPAID)
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        <Pressable
          onPress={() => {
            setStep('cart');
            setCheckoutResult(null);
            onGoToOrders();
          }}
          style={styles.primaryBtn}
        >
          <Ionicons name="receipt-outline" size={18} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Xem trong tab Đơn mua</Text>
        </Pressable>
      </ScrollView>
    );
  }

  if (step === 'checkout') {
    return (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => setStep('cart')}
            style={styles.backBtn}
            accessibilityLabel="Quay lại giỏ hàng"
          >
            <Ionicons name="arrow-back" size={18} color="#09090B" />
            <Text style={styles.backBtnText}>Giỏ hàng</Text>
          </Pressable>
          <Text style={styles.pageTitle}>Checkout &amp; GPS Goong Map</Text>
        </View>

        {error && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color="#DC2626" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>1. Địa chỉ nhận hàng &amp; GPS</Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="Họ tên người nhận"
            placeholderTextColor="#71717A"
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="Số điện thoại"
            keyboardType="phone-pad"
            placeholderTextColor="#71717A"
            style={styles.input}
          />

          <TextInput
            value={placeQuery}
            onChangeText={setPlaceQuery}
            placeholder="Tìm địa chỉ hẻm (Goong Autocomplete)..."
            placeholderTextColor="#71717A"
            style={styles.input}
          />

          {predictions.map((p) => (
            <Pressable
              key={p.placeId}
              onPress={() => void handleSelectPrediction(p)}
              style={styles.predictionRow}
            >
              <Ionicons name="location-sharp" size={16} color="#E11D48" />
              <View style={{ flex: 1 }}>
                <Text style={styles.predMain}>{p.mainText}</Text>
                <Text style={styles.predSub}>
                  {p.secondaryText || p.description}
                </Text>
              </View>
            </Pressable>
          ))}

          <Pressable
            disabled={gpsLoading}
            onPress={() => void handleUseDeviceGps()}
            style={styles.gpsBtn}
          >
            <Ionicons name="locate" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>
              {gpsLoading
                ? 'Đang lấy tọa độ GPS...'
                : 'Lấy vị trí GPS thiết bị (expo-location)'}
            </Text>
          </Pressable>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetRow}
          >
            {MOBILE_LOCATION_PRESETS.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => {
                  setAddressLine(preset.addressLine);
                  setProvince(preset.province);
                  setCoords({ lat: preset.lat, lng: preset.lng });
                  setGpsStatus(`Mẫu: ${preset.province}`);
                }}
                style={[
                  styles.presetChip,
                  addressLine === preset.addressLine && styles.presetChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    addressLine === preset.addressLine &&
                      styles.presetChipTextActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <TextInput
            value={province}
            onChangeText={(t) => {
              setProvince(t);
              setCoords(null);
            }}
            placeholder="Tỉnh / Thành phố"
            placeholderTextColor="#71717A"
            style={styles.input}
          />
          <TextInput
            value={addressLine}
            onChangeText={setAddressLine}
            placeholder="Địa chỉ chi tiết"
            placeholderTextColor="#71717A"
            style={styles.input}
          />

          {gpsStatus && <Text style={styles.gpsNotice}>{gpsStatus}</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>2. Kênh Ship Shopee 2 kênh</Text>
          {quoting && <ActivityIndicator size="small" color="#E11D48" />}
          {selectedGroups.map((g) => {
            const q = quotes.find((item) => item.shopId === g.shopId);
            const ch = shopChannels[g.shopId] || 'STANDARD';
            const expressOk = Boolean(q?.channels.EXPRESS_2H.eligible);

            return (
              <View key={g.shopId} style={styles.shopQuoteBox}>
                <Text style={styles.shopTitle}>{g.shopName}</Text>
                {q && (
                  <>
                    <Text style={styles.metaText}>
                      {ZONE_LABELS[q.shippingZone]} · {q.distanceKm} km ·{' '}
                      {q.billableWeightGrams}g
                    </Text>

                    <Pressable
                      onPress={() =>
                        setShopChannels((prev) => ({
                          ...prev,
                          [g.shopId]: 'STANDARD',
                        }))
                      }
                      style={[
                        styles.channelRow,
                        ch === 'STANDARD' && styles.channelRowActive,
                      ]}
                    >
                      <Ionicons
                        name={
                          ch === 'STANDARD'
                            ? 'radio-button-on'
                            : 'radio-button-off'
                        }
                        size={18}
                        color={ch === 'STANDARD' ? '#E11D48' : '#71717A'}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.channelTitle}>
                          SPX Tiêu chuẩn · {formatVnd(q.channels.STANDARD.fee)}
                        </Text>
                        <Text style={styles.metaText}>
                          {q.channels.STANDARD.estimatedDays}
                        </Text>
                      </View>
                    </Pressable>

                    <Pressable
                      disabled={!expressOk}
                      onPress={() =>
                        setShopChannels((prev) => ({
                          ...prev,
                          [g.shopId]: 'EXPRESS_2H',
                        }))
                      }
                      style={[
                        styles.channelRow,
                        ch === 'EXPRESS_2H' && styles.channelRowActive,
                        !expressOk && styles.channelRowDisabled,
                      ]}
                    >
                      <Ionicons
                        name={
                          !expressOk
                            ? 'lock-closed'
                            : ch === 'EXPRESS_2H'
                              ? 'radio-button-on'
                              : 'radio-button-off'
                        }
                        size={18}
                        color={
                          !expressOk
                            ? '#71717A'
                            : ch === 'EXPRESS_2H'
                              ? '#E11D48'
                              : '#71717A'
                        }
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.channelTitle}>
                          Hỏa tốc 2 Giờ ·{' '}
                          {expressOk && q.channels.EXPRESS_2H.fee !== null
                            ? formatVnd(q.channels.EXPRESS_2H.fee)
                            : 'Không khả dụng'}
                        </Text>
                        <Text style={styles.metaText}>
                          {expressOk
                            ? `${q.distanceKm} km · ~${q.durationMinutes} phút`
                            : q.channels.EXPRESS_2H.ineligibleReason}
                        </Text>
                      </View>
                    </Pressable>
                  </>
                )}
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>3. Thanh toán</Text>
          {(['COD', 'VNPAY_SANDBOX'] as const).map((method) => {
            const active = paymentMethod === method;
            return (
              <Pressable
                key={method}
                onPress={() => setPaymentMethod(method)}
                style={[styles.channelRow, active && styles.channelRowActive]}
              >
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={18}
                  color={active ? '#E11D48' : '#71717A'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.channelTitle}>
                    {method === 'COD'
                      ? 'Thanh toán khi nhận hàng (COD)'
                      : 'VNPay Sandbox (HMAC-SHA512)'}
                  </Text>
                  <Text style={styles.metaText}>
                    {method === 'COD'
                      ? 'Trả tiền mặt khi shipper giao từng đơn.'
                      : 'Hỗ trợ giữ UNPAID & Thanh toán lại khi lỗi.'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.metaText}>Tiền hàng ({selectedGroups.length} shop)</Text>
            <Text style={styles.boldText}>{formatVnd(totalGoods)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.metaText}>Phí vận chuyển</Text>
            <Text style={styles.boldText}>{formatVnd(totalShipping)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.totalLabel}>Tổng thanh toán</Text>
            <Text style={styles.totalPrice}>
              {formatVnd(totalGoods + totalShipping)}
            </Text>
          </View>
          <Pressable
            disabled={submitting}
            onPress={() => void handlePlaceOrder()}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressedBtn,
            ]}
          >
            <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>
              {submitting ? 'Đang tách đơn...' : 'Xác nhận Đặt hàng'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.headerRow}>
        <Text style={styles.pageTitle}>
          Giỏ hàng ({cart?.totalItems ?? 0})
        </Text>
        <Pressable
          onPress={() => void onRefreshCart()}
          style={styles.outlineChip}
        >
          <Ionicons name="refresh" size={15} color="#09090B" />
          <Text style={styles.outlineChipText}>Làm mới</Text>
        </Pressable>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color="#DC2626" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {loadingCart ? (
        <ActivityIndicator size="large" color="#E11D48" />
      ) : !cart || cart.shopGroups.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="bag-outline" size={30} color="#E11D48" />
          </View>
          <Text style={styles.emptyTitle}>Giỏ hàng trống</Text>
          <Text style={styles.emptySub}>
            Thêm sản phẩm ở tab Khám phá để thử đặt đơn đa shop với Goong Map
            GPS.
          </Text>
        </View>
      ) : (
        <>
          {cart.shopGroups.map((group) => (
            <View key={group.shopId} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.iconRow}>
                  <Ionicons name="storefront-outline" size={17} color="#09090B" />
                  <Text style={styles.shopTitle}>{group.shopName}</Text>
                </View>
                <Text style={styles.metaText}>{group.selectedWeightGrams}g</Text>
              </View>

              {group.items.map((item) => {
                const busy = busyKey === item.variantId;
                return (
                  <View key={item.variantId} style={styles.cartItemRow}>
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        void handleToggleItemSelected(
                          item.variantId,
                          item.selected,
                        )
                      }
                      style={styles.checkTouch}
                    >
                      <Ionicons
                        name={item.selected ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={item.selected ? '#E11D48' : '#71717A'}
                      />
                    </Pressable>

                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemName}>{item.productName}</Text>
                        <Pressable
                          disabled={busy}
                          onPress={() => void handleRemoveItem(item.variantId)}
                          style={styles.trashTouch}
                        >
                          <Ionicons name="trash-outline" size={18} color="#DC2626" />
                        </Pressable>
                      </View>
                      <Text style={styles.metaText}>
                        {item.skuCode} · Kho {item.currentStock}
                      </Text>
                      {!item.isAvailable && item.unavailableReason && (
                        <Text style={styles.errorText}>
                          {item.unavailableReason}
                        </Text>
                      )}
                      <View style={styles.rowBetween}>
                        <Text style={styles.priceText}>
                          {formatVnd(item.unitSellingPrice)}
                        </Text>
                        <View style={styles.stepper}>
                          <Pressable
                            disabled={busy || item.quantity <= 1}
                            onPress={() =>
                              void handleChangeQty(
                                item.variantId,
                                item.quantity - 1,
                                item.currentStock,
                              )
                            }
                            style={styles.stepBtn}
                          >
                            <Ionicons name="remove" size={16} color="#09090B" />
                          </Pressable>
                          <Text style={styles.stepVal}>{item.quantity}</Text>
                          <Pressable
                            disabled={busy || item.quantity >= item.currentStock}
                            onPress={() =>
                              void handleChangeQty(
                                item.variantId,
                                item.quantity + 1,
                                item.currentStock,
                              )
                            }
                            style={styles.stepBtn}
                          >
                            <Ionicons name="add" size={16} color="#09090B" />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}

          <View style={styles.summaryCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.metaText}>
                Đã chọn ({cart.selectedItemCount} sp)
              </Text>
              <Text style={styles.totalPrice}>
                {formatVnd(cart.selectedGoodsSubtotal)}
              </Text>
            </View>
            <Pressable
              disabled={cart.selectedItemCount === 0}
              onPress={() => setStep('checkout')}
              style={[
                styles.primaryBtn,
                cart.selectedItemCount === 0 && styles.disabledBtn,
              ]}
            >
              <Ionicons name="navigate-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                Đặt hàng &amp; Chọn Ship Goong Map
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  centerCardWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF1F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#09090B',
  },
  emptySub: {
    fontSize: 13.5,
    color: '#52525B',
    textAlign: 'center',
    lineHeight: 19,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  pageTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#09090B',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
  },
  outlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
  },
  outlineChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#09090B',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#09090B',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shopTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#09090B',
  },
  metaText: {
    fontSize: 12.5,
    color: '#52525B',
  },
  cartItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
  },
  checkTouch: {
    minWidth: 36,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trashTouch: {
    minWidth: 36,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
    flex: 1,
  },
  priceText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#E11D48',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 10,
  },
  stepBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    minWidth: 28,
    textAlign: 'center',
    fontWeight: '700',
    color: '#09090B',
  },
  input: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#09090B',
    backgroundColor: '#FFFFFF',
  },
  predictionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8F9FB',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  predMain: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#09090B',
  },
  predSub: {
    fontSize: 12,
    color: '#52525B',
  },
  gpsBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#09090B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  presetRow: {
    gap: 8,
    paddingVertical: 2,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F4F4F5',
  },
  presetChipActive: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#09090B',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  gpsNotice: {
    fontSize: 12.5,
    color: '#047857',
    fontWeight: '600',
  },
  shopQuoteBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8F9FB',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    gap: 8,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    minHeight: 48,
  },
  channelRowActive: {
    borderColor: '#09090B',
    backgroundColor: '#FFF1F2',
  },
  channelRowDisabled: {
    opacity: 0.65,
    backgroundColor: '#F4F4F5',
  },
  channelTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#09090B',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    padding: 16,
    gap: 10,
  },
  boldText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#09090B',
  },
  totalPrice: {
    fontSize: 19,
    fontWeight: '800',
    color: '#E11D48',
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#E11D48',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  successBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#047857',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#09090B',
  },
  primaryBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressedBtn: {
    opacity: 0.85,
  },
  disabledBtn: {
    opacity: 0.45,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    fontSize: 13,
    color: '#991B1B',
    flex: 1,
  },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warnTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#92400E',
  },
  warnText: {
    fontSize: 12.5,
    color: '#92400E',
    marginTop: 2,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  successTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#065F46',
  },
  successSub: {
    fontSize: 12,
    color: '#047857',
  },
  orderCode: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#09090B',
  },
  statusChip: {
    fontSize: 11.5,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F4F4F5',
    color: '#09090B',
  },
  vnpayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 14,
    gap: 10,
  },
  infoMsg: {
    fontSize: 13,
    color: '#075985',
    fontWeight: '600',
  },
});
