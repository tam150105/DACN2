import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MobileCartCheckoutScreen } from './src/screens/MobileCartCheckoutScreen';
import { MobileCatalogScreen } from './src/screens/MobileCatalogScreen';
import { MobileOrdersScreen } from './src/screens/MobileOrdersScreen';
import { PublicProductDto, PublicSkuDto } from './src/services/catalogApi';
import {
  addCartItemMobile,
  BUYER_DEMO_CREDENTIALS,
  BuyerAuthSession,
  BuyerCartResponseDto,
  fetchCartMobile,
  loginBuyerMobile,
  registerBuyerMobile,
} from './src/services/orderApi';

type TabKey = 'explore' | 'cart' | 'orders';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('explore');
  const [session, setSession] = useState<BuyerAuthSession | null>(null);
  const [cart, setCart] = useState<BuyerCartResponseDto | null>(null);
  const [loadingCart, setLoadingCart] = useState(false);
  const [ordersRefreshSignal, setOrdersRefreshSignal] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Auth Modal State
  const [authVisible, setAuthVisible] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(BUYER_DEMO_CREDENTIALS.email);
  const [password, setPassword] = useState(BUYER_DEMO_CREDENTIALS.password);
  const [fullName, setFullName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingAdd, setPendingAdd] = useState<{
    product: PublicProductDto;
    variant: PublicSkuDto;
    quantity: number;
  } | null>(null);

  const refreshCart = useCallback(async () => {
    if (!session) {
      setCart(null);
      return;
    }
    setLoadingCart(true);
    try {
      const data = await fetchCartMobile(session.accessToken);
      setCart(data);
    } catch {
      setCart(null);
    } finally {
      setLoadingCart(false);
    }
  }, [session]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  async function completeAuth(nextSession: BuyerAuthSession) {
    setSession(nextSession);
    setAuthVisible(false);
    setAuthError(null);
    setOrdersRefreshSignal((n) => n + 1);

    if (pendingAdd) {
      const pending = pendingAdd;
      setPendingAdd(null);
      try {
        const updated = await addCartItemMobile(nextSession.accessToken, {
          productId: pending.product.id,
          variantId: pending.variant.id,
          quantity: pending.quantity,
        });
        setCart(updated);
        setToast(`Đã thêm "${pending.product.name}" vào giỏ hàng!`);
      } catch (err) {
        setToast(
          err instanceof Error ? err.message : 'Không thêm được vào giỏ.',
        );
      }
    }
  }

  async function handleDemoLogin() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const s = await loginBuyerMobile(
        BUYER_DEMO_CREDENTIALS.email,
        BUYER_DEMO_CREDENTIALS.password,
      );
      await completeAuth(s);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAuthSubmit() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const s =
        authMode === 'login'
          ? await loginBuyerMobile(email, password)
          : await registerBuyerMobile({ email, password, fullName });
      await completeAuth(s);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Xác thực thất bại.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAddToCart(
    product: PublicProductDto,
    variant: PublicSkuDto,
    quantity: number,
  ): Promise<boolean> {
    if (!session) {
      setPendingAdd({ product, variant, quantity });
      setAuthVisible(true);
      return false;
    }

    try {
      const updated = await addCartItemMobile(session.accessToken, {
        productId: product.id,
        variantId: variant.id,
        quantity,
      });
      setCart(updated);
      setToast(`Đã thêm "${product.name}" (${variant.skuCode}) vào giỏ!`);
      return true;
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : 'Không thêm được vào giỏ hàng.',
      );
      return false;
    }
  }

  const cartBadge = cart?.totalItems ?? 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {toast && (
        <View style={styles.toastBar}>
          <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
          <Text style={styles.toastText} numberOfLines={2}>
            {toast}
          </Text>
        </View>
      )}

      <View style={styles.body}>
        {activeTab === 'explore' && (
          <MobileCatalogScreen
            session={session}
            onAddToCart={handleAddToCart}
            onOpenAuth={() => setAuthVisible(true)}
            onLogout={() => {
              setSession(null);
              setCart(null);
            }}
          />
        )}

        {activeTab === 'cart' && (
          <MobileCartCheckoutScreen
            session={session}
            cart={cart}
            loadingCart={loadingCart}
            onRefreshCart={refreshCart}
            onCartUpdated={setCart}
            onRequireLogin={() => setAuthVisible(true)}
            onGoToOrders={() => {
              setOrdersRefreshSignal((n) => n + 1);
              setActiveTab('orders');
            }}
          />
        )}

        {activeTab === 'orders' && (
          <MobileOrdersScreen
            session={session}
            refreshSignal={ordersRefreshSignal}
            onRequireLogin={() => setAuthVisible(true)}
          />
        )}
      </View>

      {/* Bottom Tab Navigation (`Khám phá · Giỏ hàng · Đơn mua`) */}
      <View style={styles.bottomNav}>
        <Pressable
          onPress={() => setActiveTab('explore')}
          style={styles.tabItem}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'explore' }}
        >
          <Ionicons
            name={activeTab === 'explore' ? 'compass' : 'compass-outline'}
            size={22}
            color={activeTab === 'explore' ? '#E11D48' : '#71717A'}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'explore' && styles.tabLabelActive,
            ]}
          >
            Khám phá
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('cart')}
          style={styles.tabItem}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'cart' }}
        >
          <View style={styles.tabIconWrap}>
            <Ionicons
              name={activeTab === 'cart' ? 'cart' : 'cart-outline'}
              size={22}
              color={activeTab === 'cart' ? '#E11D48' : '#71717A'}
            />
            {cartBadge > 0 && (
              <View style={styles.badgeCircle}>
                <Text style={styles.badgeText}>{cartBadge}</Text>
              </View>
            )}
          </View>
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'cart' && styles.tabLabelActive,
            ]}
          >
            Giỏ hàng
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setOrdersRefreshSignal((n) => n + 1);
            setActiveTab('orders');
          }}
          style={styles.tabItem}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'orders' }}
        >
          <Ionicons
            name={activeTab === 'orders' ? 'receipt' : 'receipt-outline'}
            size={22}
            color={activeTab === 'orders' ? '#E11D48' : '#71717A'}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'orders' && styles.tabLabelActive,
            ]}
          >
            Đơn mua
          </Text>
        </Pressable>
      </View>

      {/* Buyer Login / Register Modal */}
      <Modal
        visible={authVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setAuthVisible(false);
          setPendingAdd(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Đăng nhập Người mua DACN2</Text>
              <Pressable
                onPress={() => {
                  setAuthVisible(false);
                  setPendingAdd(null);
                }}
              >
                <Ionicons name="close" size={24} color="#09090B" />
              </Pressable>
            </View>

            <Pressable
              disabled={authLoading}
              onPress={() => void handleDemoLogin()}
              style={styles.demoBtn}
            >
              <Ionicons name="flash" size={17} color="#FFFFFF" />
              <Text style={styles.demoBtnText}>
                Vào nhanh Demo ({BUYER_DEMO_CREDENTIALS.email})
              </Text>
            </Pressable>

            <View style={styles.authModeRow}>
              {(['login', 'register'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setAuthMode(m)}
                  style={[
                    styles.modeChip,
                    authMode === m && styles.modeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      authMode === m && styles.modeChipTextActive,
                    ]}
                  >
                    {m === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {authMode === 'register' && (
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Họ và tên"
                placeholderTextColor="#71717A"
                style={styles.input}
              />
            )}
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              placeholderTextColor="#71717A"
              style={styles.input}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Mật khẩu"
              secureTextEntry
              placeholderTextColor="#71717A"
              style={styles.input}
            />

            {authError && <Text style={styles.errorText}>{authError}</Text>}

            <Pressable
              disabled={authLoading}
              onPress={() => void handleAuthSubmit()}
              style={styles.submitAuthBtn}
            >
              {authLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.demoBtnText}>
                  {authMode === 'login' ? 'Đăng nhập' : 'Đăng ký & Vào App'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8F9FB',
    paddingTop: Platform.OS === 'android' ? 14 : 0,
  },
  body: {
    flex: 1,
  },
  toastBar: {
    backgroundColor: '#09090B',
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
    paddingTop: 6,
    paddingBottom: Platform.OS === 'ios' ? 6 : 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIconWrap: {
    position: 'relative',
  },
  badgeCircle: {
    position: 'absolute',
    right: -10,
    top: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#71717A',
  },
  tabLabelActive: {
    color: '#E11D48',
    fontWeight: '800',
  },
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
    gap: 11,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#09090B',
  },
  demoBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#E11D48',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitAuthBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  authModeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  modeChipActive: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  modeChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#09090B',
  },
  modeChipTextActive: {
    color: '#FFFFFF',
  },
  input: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#09090B',
  },
  errorText: {
    fontSize: 13,
    color: '#DC2626',
  },
});
