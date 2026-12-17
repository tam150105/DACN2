import { Heading } from '@astryxdesign/core/Heading';
import { ArrowLeft, LockKey, Package } from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BuyerCartDrawer } from '../../components/BuyerCartDrawer';
import { BuyerCheckoutModal } from '../../components/BuyerCheckoutModal';
import { ZendoLogo } from '../../components/ZendoLogo';
import { fetchBuyNowCart, fetchCart, fetchSepayCheckout, loadBuyerSession, type BuyerCartResponseDto, type CheckoutResponseDto } from '../../services/orderApi';
import '../../styles/purchase.css';

export function BuyerPurchasePage({ checkout = false }: { checkout?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const paymentSession = checkout ? searchParams.get('paymentSession') : null;
  const productId = checkout ? searchParams.get('product') : null;
  const variantId = checkout ? searchParams.get('variant') : null;
  const quantity = Number(searchParams.get('quantity') ?? '1');
  const [session] = useState(loadBuyerSession);
  const [cart, setCart] = useState<BuyerCartResponseDto | null>(null);
  const [resumedCheckout, setResumedCheckout] = useState<CheckoutResponseDto | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);
  const token = session?.accessToken;
  const loginPath = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}&reason=${encodeURIComponent('Đăng nhập tài khoản Người mua để tiếp tục đặt hàng.')}`;
  const requestKey = JSON.stringify([session?.user.id, productId, variantId, quantity, paymentSession]);
  const activeCart = !paymentSession && loadedKey === requestKey ? cart : null;
  const activeResume = paymentSession && loadedKey === requestKey ? resumedCheckout : null;
  const loadPurchase = useCallback(async () => {
    if (!token) return;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(null);
    try {
      if (paymentSession) {
        const snapshot = await fetchSepayCheckout(token, paymentSession);
        if (sequence !== requestSequence.current) return;
        setResumedCheckout(snapshot);
        setLoadedKey(requestKey);
        return;
      }
      if ((productId !== null || variantId !== null) && !(productId && variantId)) {
        throw new Error('Thông tin sản phẩm mua ngay không hợp lệ.');
      }
      const next = productId && variantId
        ? await fetchBuyNowCart(token, { productId, variantId, quantity })
        : await fetchCart(token);
      if (sequence !== requestSequence.current) return;
      setCart(next);
      setLoadedKey(requestKey);
    } catch (err) {
      if (sequence === requestSequence.current) {
        setError(err instanceof Error ? err.message : 'Chưa tải được thông tin thanh toán.');
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [token, productId, variantId, quantity, paymentSession, requestKey]);

  useEffect(() => {
    void loadPurchase();
    return () => { requestSequence.current += 1; };
  }, [loadPurchase]);
  useEffect(() => { window.scrollTo(0, 0); }, [checkout]);

  return (
    <main className="purchase-page">
      <header className="purchase-header">
        <div className="purchase-header-content">
          <Link to="/" className="purchase-brand" aria-label="MIXI, trang chủ">
            <ZendoLogo size="md" />
          </Link>
          <Heading level={1}>{checkout ? 'Thanh toán' : 'Giỏ hàng'}</Heading>
          <Link className="purchase-back" to={productId ? '/products/' + encodeURIComponent(productId) : checkout ? '/cart' : '/'}>
            <ArrowLeft size={16} aria-hidden="true" />
            {productId ? 'Về sản phẩm' : checkout ? 'Về giỏ hàng' : 'Tiếp tục mua sắm'}
          </Link>
        </div>
      </header>

      <div className="purchase-content">
        {error && (
          <div className="buyer-inline-notice is-error purchase-error" role="alert">
            <span>{error}</span>
            <button className="btn-outline" type="button" onClick={() => void loadPurchase()}>Thử lại</button>
            <button
              className="btn-outline"
              type="button"
              onClick={() =>
                navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`)
              }
            >
              Đăng nhập lại
            </button>
          </div>
        )}
        {checkout && session && (activeCart || activeResume) ? (
          <BuyerCheckoutModal
            key={requestKey}
            open
            token={session.accessToken}
            buyerName={session.user.fullName}
            buyerId={session.user.id}
            isDemoBuyer={session.user.email === 'buyer.demo@vku.udn.vn'}
            cart={activeCart}
            initialResult={activeResume ?? undefined}
            buyNow={productId && variantId ? { productId, variantId, quantity } : undefined}
            onClose={() => navigate('/cart')}
            onOrdersCompleted={() => { if (!productId && !paymentSession) void loadPurchase(); }}
            onNavigateOrders={() => navigate('/orders')}
          />
        ) : checkout && !error ? (
          <section className="purchase-empty purchase-checkout-entry" aria-labelledby="purchase-checkout-entry-title" aria-busy={Boolean(session)}>
            {session ? (
              <>
                <Package size="2rem" weight="duotone" aria-hidden="true" />
                <Heading level={2} id="purchase-checkout-entry-title">Đang chuẩn bị đơn hàng</Heading>
              </>
            ) : (
              <>
                <LockKey size="2rem" weight="duotone" aria-hidden="true" />
                <Heading level={2} id="purchase-checkout-entry-title">Đăng nhập để thanh toán</Heading>
                <p>Đăng nhập để tiếp tục với đơn hàng này.</p>
                <Link className="btn-primary-accent purchase-sign-in" to={loginPath}>Đăng nhập</Link>
              </>
            )}
          </section>
        ) : !error && (
          <BuyerCartDrawer
            open
            asPage
            token={token ?? null}
            cart={activeCart}
            loading={loading || Boolean(token && !activeCart)}
            onClose={() => navigate('/')}
            onCartChange={setCart}
            onProceedCheckout={() => navigate('/checkout')}
            onRequestAuth={() => navigate(loginPath)}
          />
        )}
      </div>
    </main>
  );
}
