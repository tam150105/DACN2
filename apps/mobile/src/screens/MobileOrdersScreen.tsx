import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatVnd } from '../services/catalogApi';
import {
  BuyerAuthSession,
  BuyerOrderDto,
  BuyerReviewDto,
  cancelOrderMobile,
  confirmReceivedMobile,
  createReviewMobile,
  decodePolylinePointCount,
  fetchMyOrdersMobile,
  fetchMyReviewsMobile,
  OrderItemDto,
  OrderStatus,
  RetryPaymentResponseDto,
  retryPaymentMobile,
  simulateVnpayMobile,
  updateReviewMobile,
} from '../services/orderApi';

interface MobileOrdersScreenProps {
  session: BuyerAuthSession | null;
  refreshSignal: number;
  onRequireLogin: () => void;
}

const STATUS_TABS: Array<{ value: 'ALL' | OrderStatus; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING_CONFIRM', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'SHIPPING', label: 'Đang giao' },
  { value: 'COMPLETED', label: 'Hoàn tất' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_CONFIRM: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  SHIPPING: 'Đang giao',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
};

export function MobileOrdersScreen({
  session,
  refreshSignal,
  onRequireLogin,
}: MobileOrdersScreenProps) {
  const [orders, setOrders] = useState<BuyerOrderDto[]>([]);
  const [reviews, setReviews] = useState<BuyerReviewDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | OrderStatus>('ALL');
  const [banner, setBanner] = useState<string | null>(null);

  const [retryInfo, setRetryInfo] = useState<RetryPaymentResponseDto | null>(
    null,
  );
  const [retryBusy, setRetryBusy] = useState(false);

  const [reviewModal, setReviewModal] = useState<{
    orderId: string;
    item: OrderItemDto;
    existing: BuyerReviewDto | null;
  } | null>(null);
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [orderData, reviewData] = await Promise.all([
        fetchMyOrdersMobile(session.accessToken),
        fetchMyReviewsMobile(session.accessToken).catch(() => []),
      ]);
      setOrders(orderData);
      setReviews(reviewData);
    } catch (err) {
      setBanner(
        err instanceof Error ? err.message : 'Không tải được danh sách đơn mua.',
      );
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      void loadOrders();
    } else {
      setOrders([]);
      setReviews([]);
    }
  }, [session, refreshSignal, loadOrders]);

  const reviewByKey = useMemo(() => {
    const map = new Map<string, BuyerReviewDto>();
    for (const r of reviews) {
      map.set(`${r.orderId}::${r.orderItemId}`, r);
    }
    return map;
  }, [reviews]);

  const visibleOrders = useMemo(() => {
    if (filterStatus === 'ALL') return orders;
    return orders.filter((o) => o.orderStatus === filterStatus);
  }, [orders, filterStatus]);

  if (!session) {
    return (
      <View style={styles.centerWrap}>
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="receipt-outline" size={30} color="#E11D48" />
          </View>
          <Text style={styles.emptyTitle}>Theo dõi Đơn hàng &amp; Đánh giá</Text>
          <Text style={styles.emptySub}>
            Đăng nhập để xem lộ trình Goong Map, thanh toán lại VNPay và viết
            đánh giá BamiBERT đồng bộ với Website.
          </Text>
          <Pressable onPress={onRequireLogin} style={styles.primaryBtn}>
            <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Đăng nhập Người mua</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  async function handleCancel(orderId: string) {
    if (!session) return;
    setBusyId(orderId);
    setBanner(null);
    try {
      const updated = await cancelOrderMobile(session.accessToken, orderId);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setBanner(`Đã hủy đơn ${updated.orderCode} và hoàn tồn kho.`);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Không hủy được đơn.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmReceived(orderId: string) {
    if (!session) return;
    setBusyId(orderId);
    setBanner(null);
    try {
      const updated = await confirmReceivedMobile(session.accessToken, orderId);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setBanner(
        `Đơn ${updated.orderCode} đã Hoàn tất! Bạn đã có thể viết đánh giá bên dưới.`,
      );
    } catch (err) {
      setBanner(
        err instanceof Error ? err.message : 'Không xác nhận nhận hàng được.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetryVnpay(order: BuyerOrderDto) {
    if (!session) return;
    setBusyId(order.id);
    setBanner(null);
    try {
      const res = await retryPaymentMobile(
        session.accessToken,
        order.checkoutSessionId,
      );
      setRetryInfo(res);
    } catch (err) {
      setBanner(
        err instanceof Error ? err.message : 'Không mở được retry VNPay.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSimulateRetry(outcome: 'SUCCESS' | 'FAILED') {
    if (!session || !retryInfo) return;
    setRetryBusy(true);
    try {
      const sim = await simulateVnpayMobile(
        session.accessToken,
        retryInfo.checkoutSessionId,
        outcome,
      );
      setRetryInfo(null);
      await loadOrders();
      setBanner(
        sim.paid
          ? `Thanh toán lại VNPay thành công (GD ${sim.transactionNo}).`
          : 'Đơn vẫn giữ UNPAID (D-021).',
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Lỗi VNPay.');
    } finally {
      setRetryBusy(false);
    }
  }

  function openReviewForm(
    orderId: string,
    item: OrderItemDto,
    existing: BuyerReviewDto | null,
  ) {
    setReviewModal({ orderId, item, existing });
    setRating(existing?.rating ?? 5);
    setContent(existing?.content ?? '');
    setReviewError(null);
  }

  async function handleSubmitReview() {
    if (!session || !reviewModal) return;
    const trimmed = content.trim();
    if (trimmed.length < 3) {
      setReviewError('Nội dung đánh giá phải có ít nhất 3 ký tự.');
      return;
    }

    setReviewSubmitting(true);
    setReviewError(null);
    try {
      if (reviewModal.existing) {
        const revId = reviewModal.existing.id || reviewModal.existing._id || '';
        await updateReviewMobile(session.accessToken, revId, {
          rating,
          content: trimmed,
        });
        setBanner('Đã cập nhật đánh giá (hết lượt sửa — BR-OR-04) & cập nhật Trust Score.');
      } else {
        await createReviewMobile(session.accessToken, {
          orderId: reviewModal.orderId,
          orderItemId: reviewModal.item.orderItemId,
          rating,
          content: trimmed,
        });
        setBanner('Đã gửi đánh giá xác thực BamiBERT thành công!');
      }
      setReviewModal(null);
      await loadOrders();
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Gửi đánh giá thất bại.',
      );
    } finally {
      setReviewSubmitting(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerRow}>
          <Text style={styles.pageTitle}>Đơn mua của tôi ({orders.length})</Text>
          <Pressable onPress={() => void loadOrders()} style={styles.outlineChip}>
            <Ionicons name="refresh" size={15} color="#09090B" />
            <Text style={styles.outlineChipText}>Đồng bộ</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_TABS.map((tab) => {
            const active = filterStatus === tab.value;
            return (
              <Pressable
                key={tab.value}
                onPress={() => setFilterStatus(tab.value)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {banner && (
          <View style={styles.noticeBanner}>
            <Ionicons name="information-circle" size={18} color="#047857" />
            <Text style={styles.noticeText}>{banner}</Text>
          </View>
        )}

        {loading ? (
          <ActivityIndicator size="large" color="#E11D48" />
        ) : visibleOrders.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Chưa có đơn hàng nào</Text>
            <Text style={styles.emptySub}>
              Đơn hàng tạo từ App hoặc Website sẽ đồng bộ ngay tại đây.
            </Text>
          </View>
        ) : (
          visibleOrders.map((order) => {
            const busy = busyId === order.id;
            const waypointCount = decodePolylinePointCount(order.routePolyline);
            const canRetryVnpay =
              order.paymentMethod === 'VNPAY_SANDBOX' &&
              order.paymentStatus === 'UNPAID' &&
              order.orderStatus !== 'CANCELLED';

            return (
              <View key={order.id} style={styles.orderCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.orderCode}>{order.orderCode}</Text>
                  <Text style={styles.statusBadge}>
                    {STATUS_LABELS[order.orderStatus]}
                  </Text>
                </View>

                <View style={styles.rowBetween}>
                  <Text style={styles.shopTitle}>{order.shopName}</Text>
                  <Text style={styles.payText}>
                    {order.paymentMethod === 'COD'
                      ? 'COD'
                      : order.paymentStatus === 'PAID'
                        ? `${order.paymentMethod === 'SEPAY_SANDBOX' ? 'SePay' : 'VNPay'} · Đã thanh toán`
                        : `${order.paymentMethod === 'SEPAY_SANDBOX' ? 'SePay' : 'VNPay'} · Chờ thanh toán`}
                  </Text>
                </View>

                {/* Goong Polyline & Route Info Card */}
                <View style={styles.routeBox}>
                  <View style={styles.routePinLine}>
                    <Ionicons name="storefront" size={14} color="#E11D48" />
                    <Text style={styles.routeAddr} numberOfLines={1}>
                      {order.pickupAddress.province}
                    </Text>
                    <Ionicons name="arrow-forward" size={14} color="#71717A" />
                    <Ionicons name="home" size={14} color="#047857" />
                    <Text style={styles.routeAddr} numberOfLines={1}>
                      {order.shippingAddress.province}
                    </Text>
                  </View>
                  <Text style={styles.routeMeta}>
                    {order.shippingChannel === 'EXPRESS_2H'
                      ? 'Hỏa tốc 2h'
                      : 'SPX Tiêu chuẩn'}{' '}
                    · {order.distanceKm} km · ~{order.durationMinutes} phút (
                    {waypointCount} điểm Goong Polyline)
                  </Text>
                </View>

                {/* Order Items + Review Buttons */}
                {order.items.map((item) => {
                  const existingRev = reviewByKey.get(
                    `${order.id}::${item.orderItemId}`,
                  );
                  const isCompleted = order.orderStatus === 'COMPLETED';
                  const reviewed = Boolean(existingRev) || item.isReviewed;
                  const canEditOnce = Boolean(
                    existingRev && existingRev.editCount === 0,
                  );

                  return (
                    <View key={item.orderItemId} style={styles.itemBlock}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {item.productName} × {item.quantity}
                        </Text>
                        <Text style={styles.boldPrice}>
                          {formatVnd(item.unitSellingPrice)}
                        </Text>
                      </View>
                      <Text style={styles.skuText}>{item.skuCode}</Text>

                      {existingRev && (
                        <View style={styles.reviewBox}>
                          <Text style={styles.reviewStars}>
                            {'★'.repeat(existingRev.rating)} ({existingRev.rating}
                            /5)
                          </Text>
                          <Text style={styles.reviewText}>
                            “{existingRev.content}”
                          </Text>
                        </View>
                      )}

                      {!isCompleted ? (
                        <Text style={styles.lockHint}>
                          Mở đánh giá sau khi đơn Hoàn tất
                        </Text>
                      ) : !reviewed ? (
                        <Pressable
                          onPress={() =>
                            openReviewForm(order.id, item, null)
                          }
                          style={styles.reviewBtn}
                        >
                          <Ionicons name="star" size={15} color="#FFFFFF" />
                          <Text style={styles.reviewBtnText}>
                            Đánh giá sản phẩm
                          </Text>
                        </Pressable>
                      ) : canEditOnce && existingRev ? (
                        <Pressable
                          onPress={() =>
                            openReviewForm(order.id, item, existingRev)
                          }
                          style={styles.editReviewBtn}
                        >
                          <Ionicons name="create-outline" size={15} color="#09090B" />
                          <Text style={styles.editReviewBtnText}>
                            Sửa đánh giá (còn 1 lượt)
                          </Text>
                        </Pressable>
                      ) : (
                        <Text style={styles.exhaustedHint}>
                          Đã hết lượt chỉnh sửa (BR-OR-04)
                        </Text>
                      )}
                    </View>
                  );
                })}

                <View style={styles.orderFooter}>
                  <Text style={styles.grandTotal}>
                    Tổng đơn: {formatVnd(order.grandTotal)}
                  </Text>
                  <View style={styles.actionsWrap}>
                    {order.orderStatus === 'PENDING_CONFIRM' && (
                      <Pressable
                        disabled={busy}
                        onPress={() => void handleCancel(order.id)}
                        style={styles.cancelBtn}
                      >
                        <Text style={styles.cancelBtnText}>Hủy đơn</Text>
                      </Pressable>
                    )}

                    {canRetryVnpay && (
                      <Pressable
                        disabled={busy}
                        onPress={() => void handleRetryVnpay(order)}
                        style={styles.retryBtn}
                      >
                        <Ionicons name="card-outline" size={15} color="#FFFFFF" />
                        <Text style={styles.actionBtnText}>
                          Thanh toán lại VNPay
                        </Text>
                      </Pressable>
                    )}

                    {order.orderStatus === 'SHIPPING' && (
                      <Pressable
                        disabled={busy}
                        onPress={() => void handleConfirmReceived(order.id)}
                        style={styles.confirmBtn}
                      >
                        <Ionicons name="checkmark-circle" size={15} color="#FFFFFF" />
                        <Text style={styles.actionBtnText}>
                          Đã nhận được hàng
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Retry VNPay Modal */}
      <Modal
        visible={retryInfo !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setRetryInfo(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Thanh toán lại VNPay (D-021)</Text>
            {retryInfo && (
              <>
                <Text style={styles.routeMeta}>
                  Mã GD: {retryInfo.vnpTxnRef} · Số tiền:{' '}
                  {formatVnd(retryInfo.totalPayableAmount)}
                </Text>
                <Pressable
                  onPress={() => void Linking.openURL(retryInfo.paymentUrl)}
                  style={styles.editReviewBtn}
                >
                  <Text style={styles.editReviewBtnText}>
                    Mở cổng VNPay Sandbox chính thức
                  </Text>
                </Pressable>
                <Pressable
                  disabled={retryBusy}
                  onPress={() => void handleSimulateRetry('SUCCESS')}
                  style={styles.confirmBtn}
                >
                  <Text style={styles.actionBtnText}>
                    Mô phỏng Thanh toán Thành công (00)
                  </Text>
                </Pressable>
                <Pressable
                  disabled={retryBusy}
                  onPress={() => void handleSimulateRetry('FAILED')}
                  style={styles.editReviewBtn}
                >
                  <Text style={styles.editReviewBtnText}>
                    Giả lập Hủy (24 · Tiếp tục UNPAID)
                  </Text>
                </Pressable>
              </>
            )}
            <Pressable
              onPress={() => setRetryInfo(null)}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Đóng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Write / Edit Review Modal (BR-OR-02 / BR-OR-04) */}
      <Modal
        visible={reviewModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setReviewModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {reviewModal?.existing
                ? 'Sửa Đánh giá (Còn 1 lượt — BR-OR-04)'
                : 'Viết Đánh giá Xác thực'}
            </Text>
            {reviewModal && (
              <Text style={styles.shopTitle}>{reviewModal.item.productName}</Text>
            )}

            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setRating(s)}
                  style={styles.starTap}
                >
                  <Ionicons
                    name={s <= rating ? 'star' : 'star-outline'}
                    size={30}
                    color={s <= rating ? '#F59E0B' : '#D4D4D8'}
                  />
                </Pressable>
              ))}
            </View>

            <TextInput
              value={content}
              onChangeText={setContent}
              placeholder="Nhận xét về chất lượng, đóng gói, thời gian giao..."
              placeholderTextColor="#71717A"
              multiline
              numberOfLines={4}
              style={styles.reviewInput}
            />

            {reviewError && <Text style={styles.cancelBtnText}>{reviewError}</Text>}

            <Pressable
              disabled={reviewSubmitting}
              onPress={() => void handleSubmitReview()}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                {reviewSubmitting
                  ? 'Đang phân tích BamiBERT...'
                  : reviewModal?.existing
                    ? 'Lưu chỉnh sửa'
                    : 'Gửi đánh giá'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setReviewModal(null)}
              style={styles.editReviewBtn}
            >
              <Text style={styles.editReviewBtnText}>Hủy bỏ</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: { padding: 16, paddingBottom: 28, gap: 12 },
  centerWrap: { flex: 1, justifyContent: 'center', padding: 16 },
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
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#09090B' },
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
  },
  pageTitle: { fontSize: 19, fontWeight: '800', color: '#09090B' },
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
  outlineChipText: { fontSize: 12.5, fontWeight: '700', color: '#09090B' },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 13,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  filterChipActive: { backgroundColor: '#09090B', borderColor: '#09090B' },
  filterChipText: { fontSize: 12.5, fontWeight: '600', color: '#09090B' },
  filterChipTextActive: { color: '#FFFFFF' },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  noticeText: { fontSize: 13, color: '#065F46', flex: 1, fontWeight: '600' },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  orderCode: { fontSize: 13.5, fontWeight: '800', color: '#09090B' },
  statusBadge: {
    fontSize: 11.5,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFF1F2',
    color: '#E11D48',
  },
  shopTitle: { fontSize: 14, fontWeight: '700', color: '#09090B' },
  payText: { fontSize: 12, fontWeight: '700', color: '#52525B' },
  routeBox: {
    backgroundColor: '#F8F9FB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    padding: 10,
    gap: 4,
  },
  routePinLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeAddr: { fontSize: 12.5, fontWeight: '700', color: '#09090B', flex: 1 },
  routeMeta: { fontSize: 12, color: '#52525B' },
  itemBlock: {
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    paddingTop: 10,
    gap: 5,
  },
  itemTitle: { fontSize: 13.5, fontWeight: '700', color: '#09090B', flex: 1 },
  boldPrice: { fontSize: 13.5, fontWeight: '700', color: '#09090B' },
  skuText: { fontSize: 11.5, color: '#71717A' },
  reviewBox: {
    backgroundColor: '#F8F9FB',
    borderRadius: 8,
    padding: 8,
    gap: 2,
  },
  reviewStars: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  reviewText: { fontSize: 12.5, color: '#27272A' },
  lockHint: { fontSize: 12, color: '#71717A' },
  exhaustedHint: { fontSize: 12, fontWeight: '600', color: '#52525B' },
  reviewBtn: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: 10,
    backgroundColor: '#E11D48',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  editReviewBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  editReviewBtnText: { fontSize: 13, fontWeight: '700', color: '#09090B' },
  orderFooter: {
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
    paddingTop: 10,
    gap: 8,
  },
  grandTotal: { fontSize: 16, fontWeight: '800', color: '#E11D48' },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cancelBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
  retryBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#1D4ED8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#047857',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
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
  primaryBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 9, 11, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#09090B' },
  starsRow: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  starTap: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  reviewInput: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 12,
    padding: 12,
    minHeight: 96,
    textAlignVertical: 'top',
    fontSize: 14,
    color: '#09090B',
  },
});
