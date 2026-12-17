import { useGSAP } from '@gsap/react';
import {
  ArrowLeft,
  ArrowRight,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  LockKey,
  ShieldCheck,
  ShoppingBag,
  Sparkle,
  Storefront,
  Truck,
  User,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import gsap from 'gsap';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ZendoLogo } from '../../components/ZendoLogo';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import {
  loginAccount,
  loginWithGoogleAccount,
  persistAuthSession,
  registerAccount,
  type BuyerAuthSession,
} from '../../services/orderApi';
import '../../styles/auth-page.css';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: { access_token?: string; error?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

const DEMO_GOOGLE_ACCOUNTS = [
  {
    fullName: 'Nguyễn Minh Anh',
    email: 'minh.anh.zendo@gmail.com',
    initials: 'MA',
    note: 'Tài khoản mua sắm phổ thông',
  },
  {
    fullName: 'Trần Hoàng Nam',
    email: 'hoang.nam.zendo@gmail.com',
    initials: 'HN',
    note: 'Tài khoản thành viên Zendo',
  },
];

function sanitizeRedirectPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.startsWith('/login') || trimmed.startsWith('/register') || trimmed.startsWith('/auth')) {
    return '/';
  }
  return trimmed;
}

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Không tải được Google Sign-In.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Không kết nối được dịch vụ Google Sign-In.'));
    document.head.appendChild(script);
  });
}

function GoogleMark() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.55.38-2.27V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.11c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthPage({ initialMode = 'login' }: AuthPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const modeFromPath: 'login' | 'register' =
    location.pathname === '/register'
      ? 'register'
      : location.pathname === '/login'
        ? 'login'
        : searchParams.get('mode') === 'register'
          ? 'register'
          : initialMode;

  const safeRedirect = useMemo(
    () => sanitizeRedirectPath(searchParams.get('redirect')),
    [searchParams],
  );
  const reason = searchParams.get('reason');
  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

  const [role, setRole] = useState<'BUYER' | 'SELLER'>(() =>
    safeRedirect?.startsWith('/seller') ? 'SELLER' : 'BUYER',
  );
  const [fullName, setFullName] = useState('');
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGoogleChooser, setShowGoogleChooser] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');
  const [customGoogleName, setCustomGoogleName] = useState('');

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.from('.auth-shell', {
        y: 18,
        opacity: 0,
        duration: 0.55,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.auth-perk-list li', {
        x: -14,
        opacity: 0,
        duration: 0.45,
        stagger: 0.08,
        delay: 0.1,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    },
    { scope: containerRef },
  );

  const isRegister = modeFromPath === 'register';

  function switchMode(nextMode: 'login' | 'register') {
    setError(null);
    setShowGoogleChooser(false);
    const qs = location.search;
    navigate(nextMode === 'register' ? `/register${qs}` : `/login${qs}`, { replace: true });
  }

  function finishAuth(session: BuyerAuthSession) {
    persistAuthSession(session);
    const defaultDestination =
      session.user.role === 'SELLER'
        ? '/seller'
        : session.user.role === 'ADMIN'
          ? '/admin'
          : '/';
    navigate(safeRedirect ?? defaultDestination, { replace: true });
  }

  async function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session = isRegister
        ? await registerAccount({
            email: email.trim(),
            password,
            fullName: fullName.trim(),
            role,
            ...(role === 'SELLER' && shopName.trim() ? { shopName: shopName.trim() } : {}),
          })
        : await loginAccount(email.trim(), password);
      finishAuth(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác thực tài khoản lúc này.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    if (!googleClientId) {
      setShowGoogleChooser((prev) => !prev);
      return;
    }

    setBusy(true);
    try {
      await loadGoogleIdentityScript();
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2) {
        throw new Error('Trình duyệt chưa khởi tạo được dịch vụ Google Sign-In.');
      }

      const accessToken = await new Promise<string>((resolve, reject) => {
        const client = oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          callback: (resp) => {
            if (resp.error || !resp.access_token) {
              reject(new Error('Bạn đã hủy hoặc chưa hoàn tất đăng nhập Google.'));
              return;
            }
            resolve(resp.access_token);
          },
        });
        client.requestAccessToken({ prompt: 'select_account' });
      });

      const session = await loginWithGoogleAccount({
        accessToken,
        role: isRegister ? role : 'BUYER',
        ...(isRegister && role === 'SELLER' && shopName.trim()
          ? { shopName: shopName.trim() }
          : {}),
      });
      finishAuth(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập bằng Google thất bại.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDevGoogleAccount(profile: { email: string; fullName?: string }) {
    setError(null);
    setBusy(true);
    try {
      const session = await loginWithGoogleAccount({
        devProfile: profile,
        role: isRegister ? role : 'BUYER',
        ...(isRegister && role === 'SELLER' && shopName.trim()
          ? { shopName: shopName.trim() }
          : {}),
      });
      finishAuth(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page" ref={containerRef}>
      <div className="auth-shell">
        <aside className="auth-visual-panel" aria-label="Giới thiệu MIXI">
          <div className="auth-visual-orb is-one" aria-hidden="true" />
          <div className="auth-visual-orb is-two" aria-hidden="true" />

          <div className="auth-visual-top">
            <ZendoLogo size="lg" variant="light" />
            <Link to="/" className="auth-back-home">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
          </div>

          <div className="auth-visual-copy">
            <span className="auth-visual-badge">
              <Sparkle size={14} weight="fill" aria-hidden="true" />
              Mua sắm thời trang &amp; mỹ phẩm nhẹ nhàng
            </span>
            <h2>
              {isRegister
                ? 'Khởi tạo tài khoản MIXI chỉ trong vài giây'
                : 'Chào mừng bạn quay trở lại cùng MIXI'}
            </h2>
            <p>
              Một tài khoản duy nhất để lưu sản phẩm yêu thích, săn ưu đãi mỗi ngày và theo dõi
              đơn hàng giao tận tay.
            </p>
          </div>

          <ul className="auth-perk-list">
            <li>
              <span className="auth-perk-icon">
                <ShieldCheck size={18} weight="fill" aria-hidden="true" />
              </span>
              <span>Đánh giá xác thực từ người đã mua, minh bạch từng sản phẩm</span>
            </li>
            <li>
              <span className="auth-perk-icon">
                <Truck size={18} weight="fill" aria-hidden="true" />
              </span>
              <span>Theo dõi hành trình giao hàng rõ ràng từ kho đến tận nhà</span>
            </li>
            <li>
              <span className="auth-perk-icon">
                <Sparkle size={18} weight="fill" aria-hidden="true" />
              </span>
              <span>Trợ lý MIXI hỗ trợ chọn size, màu sắc và so sánh giá nhanh chóng</span>
            </li>
          </ul>
        </aside>

        <section className="auth-form-panel" aria-labelledby="auth-page-heading">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <ThemeToggleButton compact showLabel />
          </div>
          <div className="auth-mobile-top">
            <ZendoLogo size="md" />
            <Link to="/" className="auth-mobile-back">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Về MIXI</span>
            </Link>
          </div>

          <header className="auth-header-copy">
            <h1 id="auth-page-heading">
              {isRegister ? 'Tạo tài khoản MIXI' : 'Đăng nhập MIXI'}
            </h1>
            <p>
              {isRegister
                ? 'Đăng ký nhanh bằng Google hoặc email cá nhân của bạn.'
                : 'Tiếp tục với Google hoặc nhập email đã đăng ký.'}
            </p>
          </header>

          {reason && (
            <div className="auth-reason-banner" role="status">
              <ShieldCheck size={17} weight="fill" aria-hidden="true" />
              <span>{reason}</span>
            </div>
          )}

          <div className="auth-mode-tabs" role="tablist" aria-label="Chế độ tài khoản">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              className={!isRegister ? 'is-active' : ''}
              onClick={() => switchMode('login')}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              className={isRegister ? 'is-active' : ''}
              onClick={() => switchMode('register')}
            >
              Đăng ký
            </button>
          </div>

          {isRegister && (
            <div className="auth-role-row" role="group" aria-label="Loại tài khoản">
              <button
                type="button"
                className={`auth-role-pill ${role === 'BUYER' ? 'is-selected' : ''}`}
                onClick={() => setRole('BUYER')}
              >
                <ShoppingBag size={16} weight={role === 'BUYER' ? 'fill' : 'regular'} />
                <span>Người mua hàng</span>
              </button>
              <button
                type="button"
                className={`auth-role-pill ${role === 'SELLER' ? 'is-selected' : ''}`}
                onClick={() => setRole('SELLER')}
              >
                <Storefront size={16} weight={role === 'SELLER' ? 'fill' : 'regular'} />
                <span>Chủ gian hàng</span>
              </button>
            </div>
          )}

          <button
            type="button"
            className="auth-google-btn"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
          >
            <GoogleMark />
            <span>{isRegister ? 'Đăng ký nhanh với Google' : 'Tiếp tục với Google'}</span>
          </button>

          {showGoogleChooser && !googleClientId && (
            <div className="auth-google-chooser" role="region" aria-label="Chọn tài khoản Google">
              <div className="auth-google-chooser-head">
                <strong>Chọn tài khoản Google để tiếp tục</strong>
                <button
                  type="button"
                  className="auth-google-chooser-close"
                  aria-label="Đóng danh sách tài khoản Google"
                  onClick={() => setShowGoogleChooser(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="auth-google-profiles">
                {DEMO_GOOGLE_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    className="auth-google-profile-card"
                    disabled={busy}
                    onClick={() => void handleDevGoogleAccount(acc)}
                  >
                    <span className="auth-google-avatar">{acc.initials}</span>
                    <span className="auth-google-profile-meta">
                      <strong>{acc.fullName}</strong>
                      <span>
                        {acc.email} · {acc.note}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              <form
                className="auth-google-custom-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customGoogleEmail.trim()) return;
                  void handleDevGoogleAccount({
                    email: customGoogleEmail.trim(),
                    fullName: customGoogleName.trim() || undefined,
                  });
                }}
              >
                <div className="auth-google-custom-row">
                  <input
                    type="email"
                    required
                    placeholder="Nhập Gmail của bạn..."
                    value={customGoogleEmail}
                    onChange={(e) => setCustomGoogleEmail(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Họ và tên (tuỳ chọn)"
                    value={customGoogleName}
                    onChange={(e) => setCustomGoogleName(e.target.value)}
                  />
                  <button type="submit" disabled={busy}>
                    Tiếp tục
                  </button>
                </div>
              </form>

              <p className="auth-google-note">
                Khi triển khai thực tế, thêm <code>VITE_GOOGLE_CLIENT_ID</code> vào file{' '}
                <code>.env</code> để mở cửa sổ đăng nhập Google chính thức.
              </p>
            </div>
          )}

          <div className="auth-divider">hoặc dùng email &amp; mật khẩu</div>

          <form className="auth-form" onSubmit={(e) => void handleFormSubmit(e)}>
            {isRegister && (
              <div className="auth-field">
                <label htmlFor="zendo-auth-fullname">Họ và tên</label>
                <div className="auth-input-wrap">
                  <User size={18} aria-hidden="true" />
                  <input
                    id="zendo-auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Minh Anh"
                  />
                </div>
              </div>
            )}

            {isRegister && role === 'SELLER' && (
              <div className="auth-field">
                <label htmlFor="zendo-auth-shopname">Tên gian hàng</label>
                <div className="auth-input-wrap">
                  <Storefront size={18} aria-hidden="true" />
                  <input
                    id="zendo-auth-shopname"
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Ví dụ: Tiệm Nhà Mây Official"
                  />
                </div>
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="zendo-auth-email">Email</label>
              <div className="auth-input-wrap">
                <EnvelopeSimple size={18} aria-hidden="true" />
                <input
                  id="zendo-auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ban@vidu.vn"
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="zendo-auth-password">Mật khẩu</label>
              <div className="auth-input-wrap">
                <LockKey size={18} aria-hidden="true" />
                <input
                  id="zendo-auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isRegister ? 6 : undefined}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu của bạn"
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {isRegister && <span className="auth-hint">Mật khẩu tối thiểu 6 ký tự.</span>}
            </div>

            {error && (
              <p className="auth-error" role="alert">
                <WarningCircle size={17} weight="fill" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}

            <button type="submit" className="auth-submit-btn" disabled={busy}>
              <span>
                {busy
                  ? 'Đang xử lý...'
                  : isRegister
                    ? 'Tạo tài khoản MIXI'
                    : 'Đăng nhập vào MIXI'}
              </span>
              <ArrowRight size={17} weight="bold" aria-hidden="true" />
            </button>
          </form>

          <div className="auth-footer-links">
            <span>
              {isRegister ? 'Đã có tài khoản? ' : 'Bạn mới đến MIXI? '}
              <button
                type="button"
                style={{
                  border: 0,
                  background: 'transparent',
                  padding: 0,
                  color: 'var(--auth-blue)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  font: 'inherit',
                }}
                onClick={() => switchMode(isRegister ? 'login' : 'register')}
              >
                {isRegister ? 'Đăng nhập ngay' : 'Đăng ký miễn phí'}
              </button>
            </span>
            <Link to="/seller">Kênh Người Bán →</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
