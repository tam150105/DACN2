import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  CATEGORY_LABELS,
  compareProductsMobile,
  fetchPublicCatalog,
  fetchPublicShops,
  formatVnd,
  getProductImageUrl,
  MOBILE_ASPECT_LABELS_VI,
  ProductCategory,
  ProductCompareResponseDto,
  PublicProductDto,
  PublicShopDto,
  PublicSkuDto,
  resolveMobileSkuShield,
  visualSearchMobile,
  VisualSearchResponseDto,
} from '../services/catalogApi';
import { BuyerAuthSession } from '../services/orderApi';

const CATEGORIES: Array<ProductCategory | 'ALL'> = [
  'ALL',
  'FASHION',
  'LIPSTICK',
  'SKINCARE',
];

function formatAttributes(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .map(([key, value]) => `${key}: ${value}`)
    .join(' · ');
}

interface MobileCatalogScreenProps {
  session?: BuyerAuthSession | null;
  onAddToCart?: (
    product: PublicProductDto,
    variant: PublicSkuDto,
    quantity: number,
  ) => Promise<boolean>;
  onOpenAuth?: () => void;
  onLogout?: () => void;
}

export function MobileCatalogScreen({
  session,
  onAddToCart,
  onOpenAuth,
  onLogout,
}: MobileCatalogScreenProps) {
  const [keyword, setKeyword] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    ProductCategory | 'ALL'
  >('ALL');
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [products, setProducts] = useState<PublicProductDto[]>([]);
  const [shops, setShops] = useState<PublicShopDto[]>([]);
  const [dataSource, setDataSource] = useState<'api' | 'fallback'>('api');
  const [loading, setLoading] = useState(true);
  const [activeProduct, setActiveProduct] = useState<PublicProductDto | null>(
    null,
  );
  const [selectedSkuId, setSelectedSkuId] = useState<string>('');
  const [modalQty, setModalQty] = useState(1);
  const [addingSkuId, setAddingSkuId] = useState<string | null>(null);

  // Sprint 3 DAC-30 States: Visual Search (`expo-image-picker`), SKU Shield & 2-Product Quick Compare
  const [visualModalOpen, setVisualModalOpen] = useState(false);
  const [visualImageUri, setVisualImageUri] = useState<string | null>(null);
  const [visualLoading, setVisualLoading] = useState(false);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [visualResult, setVisualResult] =
    useState<VisualSearchResponseDto | null>(null);

  const [compareItems, setCompareItems] = useState<PublicProductDto[]>([]);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareResult, setCompareResult] =
    useState<ProductCompareResponseDto | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  useEffect(() => {
    void fetchPublicShops().then(setShops);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchPublicCatalog({
      q: keyword,
      category: selectedCategory,
      shopId: selectedShopId || undefined,
    }).then((result) => {
      if (cancelled) return;
      setProducts(result.products);
      setDataSource(result.source);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [keyword, selectedCategory, selectedShopId]);

  const activeShop = useMemo(
    () => shops.find((shop) => shop.shopId === selectedShopId) ?? null,
    [shops, selectedShopId],
  );

  const selectedSku: PublicSkuDto | null = useMemo(() => {
    if (!activeProduct || activeProduct.variants.length === 0) return null;
    return (
      activeProduct.variants.find((v) => v.id === selectedSkuId) ??
      activeProduct.variants[0]
    );
  }, [activeProduct, selectedSkuId]);

  const openProductDetail = (product: PublicProductDto) => {
    setActiveProduct(product);
    setModalQty(1);
    setSelectedSkuId(product.variants[0]?.id ?? '');
  };

  const triggerAddCart = async (
    product: PublicProductDto,
    variant: PublicSkuDto | undefined,
    qty: number,
  ) => {
    if (!variant || !onAddToCart) return;
    setAddingSkuId(variant.id);
    try {
      const ok = await onAddToCart(product, variant, qty);
      if (ok) {
        setActiveProduct(null);
      }
    } finally {
      setAddingSkuId(null);
    }
  };

  useEffect(() => {
    if (!compareNotice) return;
    const t = setTimeout(() => setCompareNotice(null), 3500);
    return () => clearTimeout(t);
  }, [compareNotice]);

  const toggleCompareMobile = (product: PublicProductDto) => {
    setCompareItems((prev) => {
      if (prev.some((item) => item.id === product.id)) {
        setCompareNotice(`Đã bỏ "${product.name}" khỏi so sánh nhanh.`);
        return prev.filter((item) => item.id !== product.id);
      }
      if (prev.length > 0 && prev[0].category !== product.category) {
        setCompareNotice(
          `Chỉ so sánh 2 sản phẩm CÙNG NGÀNH (${CATEGORY_LABELS[prev[0].category]}). Hãy bỏ sản phẩm cũ trước.`,
        );
        return prev;
      }
      if (prev.length >= 2) {
        setCompareNotice(
          'So sánh nhanh Mobile hỗ trợ tối đa 2 sản phẩm. Bấm "So sánh 2 SP" bên dưới hoặc bỏ bớt 1 SP.',
        );
        return prev;
      }
      setCompareNotice(
        `Đã thêm "${product.name}" (${prev.length + 1}/2).`,
      );
      return [...prev, product];
    });
  };

  const openQuickCompareModal = async () => {
    if (compareItems.length < 2) return;
    setCompareModalOpen(true);
    setCompareLoading(true);
    setCompareError(null);
    const res = await compareProductsMobile(compareItems);
    setCompareLoading(false);
    if (res.ok) {
      setCompareResult(res.data);
    } else {
      setCompareResult(null);
      setCompareError(res.message);
    }
  };

  const runPickImage = async (mode: 'camera' | 'library') => {
    setVisualError(null);
    try {
      const perm =
        mode === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (perm.status !== 'granted') {
        setVisualError(
          mode === 'camera'
            ? 'Cần cấp quyền Camera để chụp ảnh tìm kiếm sản phẩm.'
            : 'Cần cấp quyền Thư viện ảnh để chọn ảnh tìm kiếm sản phẩm.',
        );
        return;
      }

      const pickerRes =
        mode === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              quality: 0.85,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              quality: 0.85,
            });

      if (pickerRes.canceled || !pickerRes.assets?.[0]) {
        return;
      }

      const asset = pickerRes.assets[0];
      setVisualImageUri(asset.uri);
      setVisualResult(null);
      setVisualLoading(true);

      const searchRes = await visualSearchMobile({
        uri: asset.uri,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileName: asset.fileName ?? 'visual-query.jpg',
        category: selectedCategory,
      });

      setVisualLoading(false);
      if (searchRes.ok) {
        setVisualResult(searchRes.data);
      } else {
        setVisualError(searchRes.message);
      }
    } catch (err) {
      setVisualLoading(false);
      setVisualError(
        err instanceof Error
          ? err.message
          : 'Không thể mở chọn ảnh trên thiết bị.',
      );
    }
  };

  const activeShield = activeProduct
    ? resolveMobileSkuShield(activeProduct)
    : null;

  return (
    <View style={styles.screenRoot}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.badgeRow}>
            <View style={styles.brandChip}>
              <Ionicons name="bag-handle" size={14} color="#E11D48" />
              <Text style={styles.brandBadgeText}>DACN2 Marketplace</Text>
            </View>

            <View style={styles.rightHeaderPills}>
              <Text
                style={[
                  styles.sourceBadge,
                  dataSource === 'api' ? styles.liveBadge : styles.fallbackBadge,
                ]}
              >
                {dataSource === 'api' ? 'Atlas Live' : 'Dữ liệu mẫu'}
              </Text>
              {session ? (
                <Pressable onPress={onLogout} style={styles.userPill}>
                  <Ionicons name="person-circle" size={15} color="#09090B" />
                  <Text style={styles.userPillText} numberOfLines={1}>
                    {session.user.fullName.split(' ').slice(-1)[0]}
                  </Text>
                </Pressable>
              ) : onOpenAuth ? (
                <Pressable onPress={onOpenAuth} style={styles.userPill}>
                  <Ionicons name="log-in-outline" size={15} color="#E11D48" />
                  <Text style={styles.loginPillText}>Đăng nhập</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <Text style={styles.title}>Khám phá Thời trang &amp; Mỹ phẩm</Text>
          <Text style={styles.subtitle}>
            Đồng bộ đa shop Website · Goong Map · AI Trust Score
          </Text>
        </View>

        <View style={styles.filterBox}>
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={18} color="#71717A" />
            <TextInput
              value={keyword}
              onChangeText={setKeyword}
              placeholder="Tìm sản phẩm, mã SKU, gian hàng..."
              placeholderTextColor="#71717A"
              style={styles.searchInput}
            />
            <Pressable
              onPress={() => setVisualModalOpen(true)}
              style={styles.visualSearchTriggerBtn}
              accessibilityLabel="Tìm kiếm bằng hình ảnh"
            >
              <Ionicons name="camera-outline" size={18} color="#E11D48" />
              <Text style={styles.visualSearchTriggerText}>Ảnh</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <Pressable
                  key={category}
                  onPress={() => setSelectedCategory(category)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {CATEGORY_LABELS[category]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <Pressable
              onPress={() => setSelectedShopId('')}
              style={[styles.chip, selectedShopId === '' && styles.chipActive]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedShopId === '' && styles.chipTextActive,
                ]}
              >
                Tất cả shop
              </Text>
            </Pressable>
            {shops.map((shop) => {
              const active = selectedShopId === shop.shopId;
              return (
                <Pressable
                  key={shop.shopId}
                  onPress={() => setSelectedShopId(shop.shopId)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {shop.shopName}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {activeShop && (
          <View style={styles.shopBanner}>
            <Text style={styles.kicker}>GIAN HÀNG CHÍNH THỨC</Text>
            <Text style={styles.shopTitle}>{activeShop.shopName}</Text>
            <View style={styles.promoBox}>
              <Text style={styles.promoTitle}>Chính sách &amp; Khuyến mãi:</Text>
              <Text style={styles.promoText}>
                {activeShop.policyAndPromotions}
              </Text>
            </View>
          </View>
        )}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#E11D48" />
            <Text style={styles.helperText}>Đang tải danh mục...</Text>
          </View>
        ) : products.length === 0 ? (
          <View style={styles.centerBox}>
            <Text style={styles.helperText}>
              Không có sản phẩm khớp với bộ lọc hiện tại.
            </Text>
          </View>
        ) : (
          products.map((product) => {
            const firstVariant = product.variants[0];
            const prices = product.variants.map((v) => v.sellingPrice);
            const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
            const totalStock = product.variants.reduce(
              (sum, v) => sum + v.stock,
              0,
            );
            const trustPct = product.reviewSummary?.trustScorePercent;

            return (
              <View key={product.id} style={styles.card}>
                <Pressable onPress={() => openProductDetail(product)}>
                  <Image
                    source={{ uri: getProductImageUrl(product) }}
                    style={styles.cardImage}
                    resizeMode="cover"
                  />
                </Pressable>

                <View style={styles.cardTop}>
                  <Text style={styles.categoryTag}>
                    {CATEGORY_LABELS[product.category]}
                  </Text>
                  <Pressable onPress={() => setSelectedShopId(product.shopId)}>
                    <Text style={styles.shopNameLink}>{product.shopName}</Text>
                  </Pressable>
                </View>

                <Pressable onPress={() => openProductDetail(product)}>
                  <Text style={styles.productName}>{product.name}</Text>
                </Pressable>

                {product.reviewSummary &&
                  product.reviewSummary.reviewCount > 0 && (
                    <View style={styles.trustRow}>
                      <Ionicons
                        name="shield-checkmark"
                        size={14}
                        color={(trustPct ?? 100) >= 80 ? '#047857' : '#B45309'}
                      />
                      <Text style={styles.trustText}>
                        AI Trust {trustPct ?? 100}% · ★{' '}
                        {(
                          product.reviewSummary.trustWeightedRating ??
                          product.reviewSummary.avgRating
                        ).toFixed(1)}{' '}
                        ({product.reviewSummary.reviewCount})
                      </Text>
                    </View>
                  )}

                <Text style={styles.productDesc}>{product.description}</Text>

                <View style={styles.cardBottom}>
                  <View>
                    <Text style={styles.price}>{formatVnd(minPrice)}</Text>
                    <Text style={styles.stock}>
                      Còn {totalStock} sản phẩm
                    </Text>
                  </View>

                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => toggleCompareMobile(product)}
                      style={[
                        styles.compareChipBtn,
                        compareItems.some((c) => c.id === product.id) &&
                          styles.compareChipBtnActive,
                      ]}
                    >
                      <Ionicons
                        name={
                          compareItems.some((c) => c.id === product.id)
                            ? 'checkmark-circle'
                            : 'git-compare-outline'
                        }
                        size={15}
                        color={
                          compareItems.some((c) => c.id === product.id)
                            ? '#FFFFFF'
                            : '#09090B'
                        }
                      />
                      <Text
                        style={[
                          styles.compareChipText,
                          compareItems.some((c) => c.id === product.id) &&
                            styles.compareChipTextActive,
                        ]}
                      >
                        So sánh
                      </Text>
                    </Pressable>

                    {onAddToCart && firstVariant && (
                      <Pressable
                        disabled={
                          firstVariant.stock <= 0 ||
                          addingSkuId === firstVariant.id
                        }
                        onPress={() =>
                          void triggerAddCart(product, firstVariant, 1)
                        }
                        style={styles.addCartBtn}
                      >
                        <Ionicons name="cart-outline" size={16} color="#E11D48" />
                        <Text style={styles.addCartBtnText}>Thêm</Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => openProductDetail(product)}
                      style={styles.detailBtn}
                    >
                      <Text style={styles.detailBtnText}>Chi tiết</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={activeProduct !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveProduct(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {activeProduct && (
              <ScrollView>
                <View style={styles.modalHeader}>
                  <Text style={styles.categoryTag}>
                    {CATEGORY_LABELS[activeProduct.category]}
                  </Text>
                  <Pressable
                    onPress={() => setActiveProduct(null)}
                    style={styles.closeBtn}
                  >
                    <Text style={styles.closeBtnText}>Đóng</Text>
                  </Pressable>
                </View>

                <Image
                  source={{ uri: getProductImageUrl(activeProduct) }}
                  style={styles.modalImage}
                  resizeMode="cover"
                />

                <Text style={styles.modalTitle}>{activeProduct.name}</Text>
                <Pressable
                  onPress={() => {
                    setSelectedShopId(activeProduct.shopId);
                    setActiveProduct(null);
                  }}
                >
                  <Text style={styles.shopNameLink}>
                    {activeProduct.shopName} (Xem gian hàng)
                  </Text>
                </Pressable>

                <Text style={styles.modalDesc}>{activeProduct.description}</Text>

                <View style={styles.promoBox}>
                  <Text style={styles.promoTitle}>
                    Chính sách &amp; Khuyến mãi của shop:
                  </Text>
                  <Text style={styles.promoText}>
                    {activeProduct.policyAndPromotions}
                  </Text>
                </View>

                <Text style={styles.skuHeader}>Chọn biến thể SKU</Text>
                <View style={styles.skuList}>
                  {activeProduct.variants.map((variant) => {
                    const selected = selectedSku?.id === variant.id;
                    return (
                      <Pressable
                        key={variant.id}
                        onPress={() => {
                          setSelectedSkuId(variant.id);
                          setModalQty(1);
                        }}
                        style={[
                          styles.skuOption,
                          selected && styles.skuOptionSelected,
                        ]}
                      >
                        <Text style={styles.skuCode}>{variant.skuCode}</Text>
                        <Text style={styles.skuAttrs}>
                          {formatAttributes(variant.attributes)} ·{' '}
                          {formatVnd(variant.sellingPrice)} (Còn {variant.stock})
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Sprint 3 DAC-30 (`D-044`): 2-State SKU Selection Shield */}
                {activeShield && (
                  <View
                    style={[
                      styles.shieldBox,
                      activeShield.status === 'WARNING'
                        ? styles.shieldWarning
                        : styles.shieldSafe,
                    ]}
                  >
                    <View style={styles.shieldHeaderRow}>
                      <Ionicons
                        name={
                          activeShield.status === 'WARNING'
                            ? 'warning'
                            : 'shield-checkmark'
                        }
                        size={18}
                        color={
                          activeShield.status === 'WARNING'
                            ? '#B45309'
                            : '#047857'
                        }
                      />
                      <Text
                        style={[
                          styles.shieldTitle,
                          activeShield.status === 'WARNING'
                            ? styles.shieldTitleWarn
                            : styles.shieldTitleSafe,
                        ]}
                      >
                        {activeShield.status === 'WARNING'
                          ? 'KHIÊN VÀNG · '
                          : 'KHIÊN XANH · '}
                        {activeShield.title}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.shieldMsg,
                        activeShield.status === 'WARNING'
                          ? styles.shieldMsgWarn
                          : styles.shieldMsgSafe,
                      ]}
                    >
                      {activeShield.message}
                    </Text>
                    <Text style={styles.shieldMeta}>
                      {MOBILE_ASPECT_LABELS_VI[activeShield.affectedAspect] ??
                        activeShield.affectedAspect}
                      : {activeShield.positiveCount} khen ·{' '}
                      {activeShield.negativeCount} góp ý
                    </Text>
                  </View>
                )}

                {selectedSku && (
                  <View style={styles.skuSummary}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.summaryRow}>
                        Giá: <Text style={styles.price}>{formatVnd(selectedSku.sellingPrice)}</Text>
                      </Text>
                      <View style={styles.qtyStepper}>
                        <Pressable
                          disabled={modalQty <= 1}
                          onPress={() => setModalQty((q) => Math.max(1, q - 1))}
                          style={styles.qtyBtn}
                        >
                          <Ionicons name="remove" size={16} color="#09090B" />
                        </Pressable>
                        <Text style={styles.qtyText}>{modalQty}</Text>
                        <Pressable
                          disabled={modalQty >= selectedSku.stock}
                          onPress={() =>
                            setModalQty((q) => Math.min(selectedSku.stock, q + 1))
                          }
                          style={styles.qtyBtn}
                        >
                          <Ionicons name="add" size={16} color="#09090B" />
                        </Pressable>
                      </View>
                    </View>

                    {onAddToCart && (
                      <Pressable
                        disabled={
                          selectedSku.stock <= 0 ||
                          addingSkuId === selectedSku.id
                        }
                        onPress={() =>
                          void triggerAddCart(activeProduct, selectedSku, modalQty)
                        }
                        style={styles.modalAddBtn}
                      >
                        <Ionicons name="cart" size={18} color="#FFFFFF" />
                        <Text style={styles.modalAddBtnText}>
                          {selectedSku.stock <= 0
                            ? 'Hết hàng'
                            : addingSkuId === selectedSku.id
                              ? 'Đang thêm...'
                              : 'Thêm vào giỏ hàng'}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Sprint 3 DAC-30: Floating Compare Bar & Notice */}
      {(compareNotice || compareItems.length > 0) && (
        <View style={styles.floatingCompareWrap}>
          {compareNotice && (
            <View style={styles.compareToast}>
              <Text style={styles.compareToastText}>{compareNotice}</Text>
            </View>
          )}
          {compareItems.length > 0 && (
            <View style={styles.compareBar}>
              <View style={styles.compareBarInfo}>
                <Text style={styles.compareBarTitle}>
                  So sánh nhanh ({compareItems.length}/2 SP ·{' '}
                  {CATEGORY_LABELS[compareItems[0].category]})
                </Text>
                <Text style={styles.compareBarNames} numberOfLines={1}>
                  {compareItems.map((i) => i.name).join(' vs ')}
                </Text>
              </View>
              <View style={styles.compareBarBtns}>
                <Pressable
                  onPress={() => setCompareItems([])}
                  style={styles.compareClearBtn}
                >
                  <Text style={styles.compareClearText}>Bỏ</Text>
                </Pressable>
                <Pressable
                  disabled={compareItems.length < 2}
                  onPress={() => void openQuickCompareModal()}
                  style={[
                    styles.compareGoBtn,
                    compareItems.length < 2 && styles.compareGoBtnDisabled,
                  ]}
                >
                  <Text style={styles.compareGoText}>
                    {compareItems.length < 2 ? 'Chọn thêm 1' : 'So sánh 2 SP'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}

      {/* Sprint 3 DAC-30: Mobile Visual Search Modal (`expo-image-picker`) */}
      <Modal
        visible={visualModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setVisualModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tìm bằng Hình ảnh (AI)</Text>
              <Pressable
                onPress={() => setVisualModalOpen(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>Đóng</Text>
              </Pressable>
            </View>

            <ScrollView>
              <Text style={styles.subtitle}>
                Chụp hoặc chọn ảnh để YOLOv8n + CLIP 512d tìm sản phẩm tương tự.
              </Text>

              <View style={styles.visualPickerRow}>
                <Pressable
                  onPress={() => void runPickImage('camera')}
                  style={styles.visualActionBtn}
                >
                  <Ionicons name="camera" size={18} color="#FFFFFF" />
                  <Text style={styles.visualActionBtnText}>Chụp ảnh</Text>
                </Pressable>
                <Pressable
                  onPress={() => void runPickImage('library')}
                  style={[styles.visualActionBtn, styles.visualActionBtnDark]}
                >
                  <Ionicons name="images" size={18} color="#FFFFFF" />
                  <Text style={styles.visualActionBtnText}>Thư viện ảnh</Text>
                </Pressable>
              </View>

              {visualImageUri && (
                <View style={styles.visualPreviewWrap}>
                  <Image
                    source={{ uri: visualImageUri }}
                    style={styles.visualPreviewImg}
                    resizeMode="contain"
                  />
                  {visualResult?.detection && (
                    <View
                      style={[
                        styles.mobileBboxRect,
                        {
                          left: `${Math.max(0, visualResult.detection.bbox[0]) * 100}%`,
                          top: `${Math.max(0, visualResult.detection.bbox[1]) * 100}%`,
                          width: `${Math.max(0.08, visualResult.detection.bbox[2] - visualResult.detection.bbox[0]) * 100}%`,
                          height: `${Math.max(0.08, visualResult.detection.bbox[3] - visualResult.detection.bbox[1]) * 100}%`,
                        },
                      ]}
                    >
                      <Text style={styles.mobileBboxTag}>
                        {visualResult.detection.cropMode ===
                        'FULL_IMAGE_FALLBACK'
                          ? 'Phân tích toàn ảnh'
                          : `${visualResult.detection.detectedLabel ?? 'YOLOv8n'}`}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {visualLoading && (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="large" color="#E11D48" />
                  <Text style={styles.helperText}>
                    Đang chạy YOLOv8n + CLIP Visual Search...
                  </Text>
                </View>
              )}

              {visualError && (
                <View style={styles.visualErrBox}>
                  <Text style={styles.visualErrText}>{visualError}</Text>
                </View>
              )}

              {visualResult && (
                <View style={styles.visualResultsList}>
                  <Text style={styles.skuHeader}>
                    Kết quả khớp nhất ({visualResult.items.length} SP ·{' '}
                    {Math.round(visualResult.latencyMs)}ms)
                  </Text>
                  {visualResult.items.map(({ similarityPercent, product }) => {
                    const prices = product.variants.map((v) => v.sellingPrice);
                    const minP = prices.length > 0 ? Math.min(...prices) : 0;
                    return (
                      <Pressable
                        key={product.id}
                        style={styles.visualMatchItem}
                        onPress={() => {
                          setVisualModalOpen(false);
                          openProductDetail(product);
                        }}
                      >
                        <Image
                          source={{ uri: getProductImageUrl(product) }}
                          style={styles.visualMatchThumb}
                        />
                        <View style={styles.visualMatchMeta}>
                          <Text style={styles.similarityPill}>
                            Tương đồng {similarityPercent.toFixed(1)}%
                          </Text>
                          <Text style={styles.productName} numberOfLines={2}>
                            {product.name}
                          </Text>
                          <Text style={styles.price}>{formatVnd(minP)}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Sprint 3 DAC-30: Mobile Quick Compare 2-Product Modal */}
      <Modal
        visible={compareModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setCompareModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>So sánh nhanh 2 Sản phẩm</Text>
              <Pressable
                onPress={() => setCompareModalOpen(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>Đóng</Text>
              </Pressable>
            </View>

            <ScrollView>
              {compareLoading ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="large" color="#E11D48" />
                  <Text style={styles.helperText}>
                    Đang tổng hợp dữ liệu so sánh từ AI Harness...
                  </Text>
                </View>
              ) : compareError ? (
                <View style={styles.visualErrBox}>
                  <Text style={styles.visualErrText}>{compareError}</Text>
                </View>
              ) : compareResult ? (
                <View style={styles.mobileCompareBody}>
                  {compareResult.source === 'preview' && (
                    <Text style={styles.comparePreviewHint}>
                      Chế độ xem trước từ dữ liệu Catalog (chờ Backend DAC-26)
                    </Text>
                  )}

                  <View style={styles.mobileCompareCols}>
                    {compareResult.products.map((col) => (
                      <View key={col.product.id} style={styles.mobileCompareColCard}>
                        <Image
                          source={{ uri: getProductImageUrl(col.product) }}
                          style={styles.mobileCompareImg}
                        />
                        <Text style={styles.mobileCompareName} numberOfLines={2}>
                          {col.product.name}
                        </Text>
                        <Text style={styles.price}>{formatVnd(col.minPrice)}</Text>
                        <Text style={styles.mobileCompareMetric}>
                          ★ {col.trustWeightedRating.toFixed(1)} · Trust{' '}
                          {col.trustScorePercent}%
                        </Text>
                        <Text style={styles.mobileCompareMetric}>
                          Kho: {col.totalStock} sp
                        </Text>
                        <Text
                          style={[
                            styles.mobileCompareShieldBadge,
                            col.skuShield.status === 'WARNING'
                              ? styles.shieldTitleWarn
                              : styles.shieldTitleSafe,
                          ]}
                        >
                          {col.skuShield.status === 'WARNING'
                            ? 'Khiên Vàng (Lưu ý)'
                            : 'Khiên Xanh (An toàn)'}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.mobileVerdictBox}>
                    <Text style={styles.mobileVerdictTitle}>
                      AI Harness Chốt Kèo Tư Vấn
                    </Text>
                    <Text style={styles.mobileVerdictText}>
                      {compareResult.aiVerdict}
                    </Text>
                  </View>

                  <Text style={styles.skuHeader}>
                    Điểm từng tiêu chí (Wilson 95%)
                  </Text>
                  {compareResult.radarAxes.map((axis) => (
                    <View key={axis} style={styles.mobileAxisRow}>
                      <Text style={styles.mobileAxisLabel}>
                        {MOBILE_ASPECT_LABELS_VI[axis] ?? axis}
                      </Text>
                      <View style={styles.mobileAxisValues}>
                        {compareResult.products.map((col) => {
                          const score =
                            col.wilsonAspectScores[axis]?.wilsonScore ?? 0;
                          return (
                            <Text key={col.product.id} style={styles.mobileAxisScore}>
                              {score.toFixed(0)}%
                            </Text>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: '#F8F9FB' },
  container: { padding: 16, paddingBottom: 28 },
  header: { marginBottom: 14 },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  brandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF1F2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  brandBadgeText: { color: '#E11D48', fontSize: 12, fontWeight: '800' },
  rightHeaderPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sourceBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11.5,
    fontWeight: '700',
  },
  liveBadge: { backgroundColor: '#ECFDF5', color: '#047857' },
  fallbackBadge: { backgroundColor: '#FFFBEB', color: '#B45309' },
  userPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  userPillText: { fontSize: 11.5, fontWeight: '700', color: '#09090B', maxWidth: 80 },
  loginPillText: { fontSize: 11.5, fontWeight: '700', color: '#E11D48' },
  title: { fontSize: 21, fontWeight: '800', color: '#09090B' },
  subtitle: { fontSize: 13, color: '#52525B', marginTop: 3 },
  filterBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    padding: 12,
    marginBottom: 14,
    gap: 8,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 10,
    paddingHorizontal: 11,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 9,
    fontSize: 14,
    color: '#09090B',
  },
  chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 999,
    paddingHorizontal: 13,
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: '#09090B', borderColor: '#09090B' },
  chipText: { fontSize: 13, color: '#09090B', fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF' },
  shopBanner: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  kicker: { fontSize: 11, fontWeight: '800', color: '#E11D48' },
  shopTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#09090B',
    marginTop: 4,
    marginBottom: 6,
  },
  promoBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  promoTitle: { fontSize: 12.5, fontWeight: '700', color: '#92400E' },
  promoText: { fontSize: 12.5, color: '#92400E', marginTop: 2 },
  centerBox: { padding: 28, alignItems: 'center' },
  helperText: { marginTop: 8, color: '#52525B', fontSize: 14, textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardImage: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    backgroundColor: '#F4F4F5',
    marginBottom: 10,
  },
  modalImage: {
    width: '100%',
    height: 210,
    borderRadius: 12,
    backgroundColor: '#F4F4F5',
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  categoryTag: {
    backgroundColor: '#F4F4F5',
    color: '#09090B',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  shopNameLink: {
    color: '#E11D48',
    fontSize: 12,
    fontWeight: '700',
  },
  productName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#09090B',
    marginBottom: 4,
  },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  trustText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  productDesc: { fontSize: 13, color: '#52525B', marginBottom: 10 },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    paddingTop: 10,
  },
  price: { fontSize: 16, fontWeight: '800', color: '#E11D48' },
  stock: { fontSize: 12, color: '#52525B' },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#FECDD3',
    backgroundColor: '#FFF1F2',
    paddingHorizontal: 11,
    minHeight: 40,
    borderRadius: 10,
  },
  addCartBtnText: { fontSize: 13, fontWeight: '700', color: '#E11D48' },
  detailBtn: {
    backgroundColor: '#09090B',
    paddingHorizontal: 13,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 10,
  },
  detailBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 9, 11, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  closeBtnText: { fontSize: 13, fontWeight: '700', color: '#09090B' },
  modalTitle: { fontSize: 19, fontWeight: '800', color: '#09090B', marginBottom: 4 },
  modalDesc: { fontSize: 13.5, color: '#27272A', marginTop: 8, marginBottom: 8 },
  skuHeader: { fontSize: 14.5, fontWeight: '800', color: '#09090B', marginTop: 12, marginBottom: 8 },
  skuList: { gap: 8, marginBottom: 12 },
  skuOption: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 10,
    padding: 10,
  },
  skuOptionSelected: { borderColor: '#09090B', backgroundColor: '#FFF1F2' },
  skuCode: { fontSize: 12, fontWeight: '800', color: '#E11D48' },
  skuAttrs: { fontSize: 13, color: '#09090B', marginTop: 2 },
  skuSummary: { backgroundColor: '#F8F9FB', borderRadius: 12, padding: 12, gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryRow: { fontSize: 14, color: '#09090B', fontWeight: '600' },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 9,
  },
  qtyBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  qtyText: { minWidth: 26, textAlign: 'center', fontWeight: '700', color: '#09090B' },
  modalAddBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#E11D48',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalAddBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  visualSearchTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF1F2',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  visualSearchTriggerText: { fontSize: 12, fontWeight: '700', color: '#E11D48' },
  compareChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 9,
    minHeight: 40,
    borderRadius: 10,
  },
  compareChipBtnActive: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  compareChipText: { fontSize: 12, fontWeight: '700', color: '#09090B' },
  compareChipTextActive: { color: '#FFFFFF' },
  shieldBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
    gap: 4,
  },
  shieldSafe: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  shieldWarning: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  shieldHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shieldTitle: { fontSize: 13, fontWeight: '800', flex: 1 },
  shieldTitleSafe: { color: '#047857' },
  shieldTitleWarn: { color: '#B45309' },
  shieldMsg: { fontSize: 12.5, lineHeight: 18 },
  shieldMsgSafe: { color: '#065F46' },
  shieldMsgWarn: { color: '#92400E' },
  shieldMeta: { fontSize: 11.5, fontWeight: '600', color: '#52525B' },
  floatingCompareWrap: { paddingHorizontal: 14, paddingBottom: 10, gap: 6 },
  compareToast: {
    backgroundColor: '#18181B',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  compareToastText: { color: '#FEF3C7', fontSize: 12.5, fontWeight: '600' },
  compareBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 14,
    padding: 10,
  },
  compareBarInfo: { flex: 1 },
  compareBarTitle: { fontSize: 12.5, fontWeight: '800', color: '#09090B' },
  compareBarNames: { fontSize: 11.5, color: '#52525B', marginTop: 2 },
  compareBarBtns: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  compareClearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  compareClearText: { fontSize: 12, fontWeight: '700', color: '#52525B' },
  compareGoBtn: {
    backgroundColor: '#E11D48',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  compareGoBtnDisabled: { backgroundColor: '#A1A1AA' },
  compareGoText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  visualPickerRow: { flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 14 },
  visualActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#E11D48',
    borderRadius: 12,
    minHeight: 44,
  },
  visualActionBtnDark: { backgroundColor: '#09090B' },
  visualActionBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  visualPreviewWrap: {
    position: 'relative',
    width: '100%',
    height: 220,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#09090B',
    marginBottom: 12,
  },
  visualPreviewImg: { width: '100%', height: '100%' },
  mobileBboxRect: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#FB7185',
    borderRadius: 8,
  },
  mobileBboxTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(9, 9, 11, 0.85)',
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  visualErrBox: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  visualErrText: { fontSize: 12.5, color: '#9F1239', lineHeight: 18 },
  visualResultsList: { gap: 10, paddingBottom: 16 },
  visualMatchItem: {
    flexDirection: 'row',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  visualMatchThumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#F4F4F5' },
  visualMatchMeta: { flex: 1, gap: 4 },
  similarityPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#047857',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  mobileCompareBody: { gap: 12, paddingBottom: 16 },
  comparePreviewHint: {
    fontSize: 11.5,
    color: '#B45309',
    backgroundColor: '#FFFBEB',
    padding: 8,
    borderRadius: 8,
  },
  mobileCompareCols: { flexDirection: 'row', gap: 10 },
  mobileCompareColCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    padding: 10,
    gap: 4,
    backgroundColor: '#FFFFFF',
  },
  mobileCompareImg: { width: '100%', height: 110, borderRadius: 8, backgroundColor: '#F4F4F5' },
  mobileCompareName: { fontSize: 13, fontWeight: '800', color: '#09090B' },
  mobileCompareMetric: { fontSize: 12, color: '#27272A', fontWeight: '600' },
  mobileCompareShieldBadge: { fontSize: 11.5, fontWeight: '800', marginTop: 2 },
  mobileVerdictBox: {
    backgroundColor: '#18181B',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  mobileVerdictTitle: { color: '#FDA4AF', fontSize: 12, fontWeight: '800' },
  mobileVerdictText: { color: '#F4F4F5', fontSize: 13, lineHeight: 19 },
  mobileAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  mobileAxisLabel: { fontSize: 12.5, fontWeight: '700', color: '#27272A' },
  mobileAxisValues: { flexDirection: 'row', gap: 14 },
  mobileAxisScore: { fontSize: 12.5, fontWeight: '800', color: '#09090B', minWidth: 36, textAlign: 'right' },
});
