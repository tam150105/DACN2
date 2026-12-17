import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Package, Scales, ShieldCheck, ShoppingBag, Storefront } from '@phosphor-icons/react';
import { ChristmasSnowOverlay } from './components/ChristmasSnowOverlay';
import { SmoothScrollProvider } from './components/SmoothScrollProvider';
import { TopSloganBar } from './components/TopSloganBar';
import { ZendoLogo } from './components/ZendoLogo';
import { ThemeToggleButton } from './components/ThemeToggleButton';
import { AdminPortalPage } from './pages/admin/AdminPortalPage';
import { AuthPage } from './pages/auth/AuthPage';
import { BuyerAccountPage } from './pages/buyer/BuyerAccountPage';
import { BuyerCatalogPage } from './pages/buyer/BuyerCatalogPage';
import { BuyerOrdersPage } from './pages/buyer/BuyerOrdersPage';
import { BuyerPurchasePage } from './pages/buyer/BuyerPurchasePage';
import { MobileSepayReturnPage } from './pages/buyer/MobileSepayReturnPage';
import { CampaignLandingPage } from './pages/buyer/CampaignLandingPage';
import { ProductComparePage } from './pages/buyer/ProductComparePage';
import { ProductDetailPage } from './pages/buyer/ProductDetailPage';
import { ShopStorefrontPage } from './pages/buyer/ShopStorefrontPage';
import { VirtualTryOnStudioPage } from './pages/buyer/VirtualTryOnStudioPage';
import { SellerCatalogPage } from './pages/seller/SellerCatalogPage';

function TopChannelBar() {
  const location = useLocation();
  // Dedicated full-screen pages own 100% of the viewport
  if (
    location.pathname.startsWith('/shops/') ||
    location.pathname.startsWith('/campaigns/') ||
    location.pathname.startsWith('/products/') ||
    location.pathname === '/try-on' ||
    location.pathname.startsWith('/try-on/') ||
    location.pathname === '/orders' ||
    location.pathname.startsWith('/orders/') ||
    location.pathname === '/account' ||
    location.pathname.startsWith('/account/') ||
    location.pathname.startsWith('/user/account') ||
    location.pathname === '/admin' ||
    location.pathname.startsWith('/admin/') ||
    ['/', '/buyer/catalog', '/cart', '/checkout', '/login', '/register', '/auth'].includes(
      location.pathname,
    ) ||
    (location.search.includes('design=1') && window.parent !== window)
  ) {
    return null;
  }

  const isAdmin = location.pathname.startsWith('/admin');
  const isSeller = location.pathname.startsWith('/seller');
  const isOrders = location.pathname.startsWith('/orders');
  const isCompare = location.pathname.startsWith('/compare');

  return (
    <div
      className="top-channel-bar"
      style={{
        background: 'var(--surface, #ffffff)',
        color: 'var(--ink, #0f172a)',
        padding: '10px 20px',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        fontSize: 12.5,
        fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, system-ui, sans-serif',
        borderBottom: '1px solid var(--border, #dce7f5)',
      }}
    >
      <Link to="/" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
        <ZendoLogo size="sm" subtitle={isSeller ? 'Kênh Người Bán' : 'So Sánh Sản Phẩm'} />
      </Link>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 13px',
            borderRadius: 999,
            textDecoration: 'none',
            fontWeight: 650,
            background: !isSeller && !isOrders && !isCompare && !isAdmin ? '#2563eb' : '#eff6ff',
            color: !isSeller && !isOrders && !isCompare && !isAdmin ? '#ffffff' : '#1e3a8a',
          }}
        >
          <ShoppingBag size={14} weight="fill" aria-hidden="true" />
          <span>Mua sắm</span>
        </Link>
        <Link
          to="/compare"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 13px',
            borderRadius: 999,
            textDecoration: 'none',
            fontWeight: 650,
            background: isCompare ? '#2563eb' : '#eff6ff',
            color: isCompare ? '#ffffff' : '#1e3a8a',
          }}
        >
          <Scales size={14} weight="fill" aria-hidden="true" />
          <span>So sánh</span>
        </Link>
        <Link
          to="/orders"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 13px',
            borderRadius: 999,
            textDecoration: 'none',
            fontWeight: 650,
            background: isOrders ? '#2563eb' : '#eff6ff',
            color: isOrders ? '#ffffff' : '#1e3a8a',
          }}
        >
          <Package size={14} weight="fill" aria-hidden="true" />
          <span>Đơn mua</span>
        </Link>
        <Link
          to="/seller"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 13px',
            borderRadius: 999,
            textDecoration: 'none',
            fontWeight: 650,
            background: isSeller ? '#2563eb' : '#eff6ff',
            color: isSeller ? '#ffffff' : '#1e3a8a',
          }}
        >
          <Storefront size={14} weight="fill" aria-hidden="true" />
          <span>Kênh Người Bán</span>
        </Link>
        <Link
          to="/admin"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 13px',
            borderRadius: 999,
            textDecoration: 'none',
            fontWeight: 650,
            background: isAdmin ? '#2563eb' : '#eff6ff',
            color: isAdmin ? '#ffffff' : '#1e3a8a',
          }}
        >
          <ShieldCheck size={14} weight="fill" aria-hidden="true" />
          <span>Quản Trị Sàn</span>
        </Link>
        <ThemeToggleButton compact />
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <SmoothScrollProvider>
        <ChristmasSnowOverlay />
        <TopSloganBar />
        <TopChannelBar />
        <Routes>
          <Route path="/" element={<BuyerCatalogPage />} />
          <Route path="/buyer/catalog" element={<BuyerCatalogPage />} />
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/register" element={<AuthPage initialMode="register" />} />
          <Route path="/auth" element={<AuthPage initialMode="login" />} />
          <Route path="/products/:productId" element={<ProductDetailPage />} />
          <Route path="/shops/:shopId" element={<ShopStorefrontPage />} />
          <Route path="/campaigns/:slug" element={<CampaignLandingPage />} />
          <Route path="/try-on" element={<VirtualTryOnStudioPage />} />
          <Route path="/compare" element={<ProductComparePage />} />
          <Route path="/cart" element={<BuyerPurchasePage key="cart" />} />
          <Route path="/checkout" element={<BuyerPurchasePage key="checkout" checkout />} />
          <Route path="/orders" element={<BuyerOrdersPage />} />
          <Route path="/orders/vnpay-return" element={<BuyerOrdersPage />} />
          <Route path="/payments/sepay/return" element={<MobileSepayReturnPage />} />
          <Route path="/account" element={<BuyerAccountPage />} />
          <Route path="/user/account/*" element={<Navigate to="/account" replace />} />
          <Route path="/seller" element={<SellerCatalogPage />} />
          <Route path="/admin" element={<AdminPortalPage />} />
          <Route path="/admin/cases/:caseId" element={<AdminPortalPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SmoothScrollProvider>
    </BrowserRouter>
  );
}

export default App;
