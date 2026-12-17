import { Heading } from '@astryxdesign/core/Heading';
import { EnvelopeSimple, LockKey, User, WarningCircle, X } from '@phosphor-icons/react';
import { MorphIcon } from 'morphicons/react';
import { type FormEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BUYER_DEMO_CREDENTIALS,
  type BuyerAuthSession,
  loginBuyerAccount,
  registerBuyerAccount,
  saveBuyerSession,
} from '../services/orderApi';
import { ZendoLogo } from './ZendoLogo';
import '../styles/buyer-auth.css';

const LOCK = 'M7 10V7a5 5 0 0 1 10 0v3 M6 10h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z M12 14v2';
const JOIN = 'M13 20H3v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 4 2 M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M19 12v7 M15.5 15.5h7';
const EYE = 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z';
const EYE_OFF = 'M2 12s3.5-6 10-6c6.5 0 10 6 10 6a16 16 0 0 1-3 3.4 M15.5 17.4a10.6 10.6 0 0 1-3.5.6c-6.5 0-10-6-10-6 M4 4l16 16';
const ARROW = 'M4 12h15 M13 6l6 6-6 6';
const WAIT = 'M19 12a7 7 0 1 1-7-7';
const CHECK = 'M5 12l4 4L19 6';

type AuthMode = 'login' | 'register';

interface AuthDialogProps {
  reason?: string | null;
  showDemoLogin?: boolean;
  onClose: () => void;
  onSuccess: (session: BuyerAuthSession) => void;
}

interface BuyerAuthModalProps extends AuthDialogProps {
  open: boolean;
}

export function BuyerAuthModal({ open, ...props }: BuyerAuthModalProps) {
  return open ? <BuyerAuthDialog {...props} /> : null;
}

function BuyerAuthDialog({ reason, showDemoLogin = true, onClose, onSuccess }: AuthDialogProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const isMounted = useRef(false);
  const submitGuard = useRef(false);
  const successTimer = useRef<number | undefined>(undefined);
  const [mode, setMode] = useState<AuthMode>('login');
  const [emails, setEmails] = useState({ login: '', register: '' });
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'submitting' | 'success'>('idle');
  const [error, setError] = useState<string | null>(null);

  const registering = mode === 'register';
  const busy = phase !== 'idle';
  const heading = registering ? 'Tạo tài khoản' : 'Đăng nhập';
  const emblem = phase === 'success' ? CHECK : registering ? JOIN : LOCK;
  const buttonLabel = phase === 'success'
    ? registering ? 'Đã tạo tài khoản' : 'Đăng nhập thành công'
    : phase === 'submitting'
      ? registering ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…'
      : heading;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousOverflow = document.documentElement.style.overflow;
    isMounted.current = true;
    element.showModal();
    document.documentElement.style.overflow = 'hidden';
    if (window.matchMedia('(pointer: fine)').matches) emailField.current?.focus({ preventScroll: true });

    return () => {
      isMounted.current = false;
      window.clearTimeout(successTimer.current);
      document.documentElement.style.overflow = previousOverflow;
      element.close();
    };
  }, []);

  function changeMode(next: AuthMode) {
    if (next === mode || submitGuard.current) return;
    setMode(next);
    setPassword('');
    setShowPassword(false);
    setError(null);
  }

  async function authenticate(request: () => Promise<BuyerAuthSession>) {
    if (submitGuard.current) return;
    submitGuard.current = true;
    setPhase('submitting');
    setError(null);

    try {
      const session = await request();
      if (!isMounted.current) return;
      setPhase('success');

      const complete = () => {
        saveBuyerSession(session);
        onSuccess(session);
      };
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) complete();
      else successTimer.current = window.setTimeout(complete, 340);
    } catch (cause) {
      if (!isMounted.current) return;
      setError(cause instanceof Error ? cause.message : 'Chưa thể xác thực tài khoản. Vui lòng thử lại.');
      setPhase('idle');
      submitGuard.current = false;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = emails[mode].trim();
    if (registering && !fullName.trim()) {
      setError('Vui lòng nhập họ và tên.');
      return;
    }
    void authenticate(() => registering
      ? registerBuyerAccount({ email, password, fullName: fullName.trim() })
      : loginBuyerAccount(email, password));
  }

  function close() {
    if (phase !== 'success') onClose();
  }

  return (
    <dialog
      className="buyer-account-dialog"
      ref={dialog}
      aria-labelledby={id + '-title'}
      aria-describedby={reason ? id + '-reason' : undefined}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div className="buyer-account-layout">
        <div className="buyer-account-art" data-mode={mode} aria-hidden="true">
          <div className="buyer-account-mark">
            <ZendoLogo size="sm" variant="light" />
          </div>
          <div className="buyer-account-orbit">
            <div className="buyer-account-emblem">
              <MorphIcon icon={emblem} size={72}
                strokeWidth={1.45} reducedMotion="user" spring="smooth" />
            </div>
          </div>
        </div>

        <div className="buyer-account-panel">
          <button className="buyer-account-close" type="button" onClick={close}
            disabled={phase === 'success'} aria-label="Đóng cửa sổ đăng nhập">
            <X size={20} aria-hidden="true" />
          </button>

          <header className="buyer-account-heading">
            <div className="buyer-account-mark buyer-account-mark-mobile" aria-hidden="true">
              <ZendoLogo size="sm" />
            </div>
            <Heading level={2} id={id + '-title'} className="buyer-account-title" key={mode}>{heading}</Heading>
            <span className="buyer-account-compact-emblem" aria-hidden="true">
              <MorphIcon icon={emblem} size={24} reducedMotion="user" spring="smooth" />
            </span>
          </header>
          {reason && <p className="buyer-account-reason" id={id + '-reason'}>{reason}</p>}

          <div className="buyer-account-mode" role="group" aria-label="Chọn chế độ tài khoản" data-mode={mode}>
            <button type="button" disabled={busy} aria-pressed={!registering} onClick={() => changeMode('login')}>Đăng nhập</button>
            <button type="button" disabled={busy} aria-pressed={registering} onClick={() => changeMode('register')}>Đăng ký</button>
          </div>

          <form className="buyer-account-form" onSubmit={handleSubmit} aria-busy={phase === 'submitting'}>
            <fieldset disabled={busy}>
              <div className="buyer-account-name" data-visible={registering}>
                <div>
                  {registering && (
                    <div className="buyer-account-field">
                      <label htmlFor={id + '-name'}>Họ và tên</label>
                      <div className="buyer-account-input">
                        <User size={18} aria-hidden="true" />
                        <input id={id + '-name'} name="buyer-register-name" value={fullName}
                          onChange={(event) => setFullName(event.target.value)} autoComplete="section-buyer-register name" required />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="buyer-account-field">
                <label htmlFor={id + '-email'}>Email</label>
                <div className="buyer-account-input">
                  <EnvelopeSimple size={19} aria-hidden="true" />
                  <input id={id + '-email'} ref={emailField} name={registering ? 'buyer-register-email' : 'buyer-login-email'}
                    type="email" inputMode="email" autoCapitalize="none" spellCheck={false}
                    autoComplete={registering ? 'section-buyer-register email' : 'section-buyer-login username'}
                    value={emails[mode]} onChange={(event) => setEmails({ ...emails, [mode]: event.target.value })}
                    placeholder="ban@vidu.vn" required />
                </div>
              </div>

              <div className="buyer-account-field">
                <label htmlFor={id + '-password'}>Mật khẩu</label>
                <div className="buyer-account-input">
                  <LockKey size={18} aria-hidden="true" />
                  <input id={id + '-password'} name={registering ? 'buyer-register-password' : 'buyer-login-password'}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={registering ? 'section-buyer-register new-password' : 'section-buyer-login current-password'}
                    value={password} onChange={(event) => setPassword(event.target.value)}
                    minLength={registering ? 6 : undefined} aria-describedby={registering ? id + '-hint' : undefined} required />
                  <button className="buyer-account-visibility" type="button" onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                    <MorphIcon icon={showPassword ? EYE_OFF : EYE} size={20} reducedMotion="user" />
                  </button>
                </div>
                {registering && <span className="buyer-account-hint" id={id + '-hint'}>Ít nhất 6 ký tự.</span>}
              </div>

              {error && (
                <p className="buyer-account-error" role="alert"><WarningCircle size={18} aria-hidden="true" /> {error}</p>
              )}

              <button className="buyer-account-submit" type="submit" data-phase={phase}>
                <span>{buttonLabel}</span>
                <span className="buyer-account-submit-icon">
                  <MorphIcon icon={phase === 'success' ? CHECK : phase === 'submitting' ? WAIT : ARROW}
                    size={21} reducedMotion="user" spring="smooth" />
                </span>
              </button>
            </fieldset>
            <span className="buyer-account-live" role="status">{busy ? buttonLabel : ''}</span>
          </form>

          {showDemoLogin && !registering && (
            <button className="buyer-account-demo" type="button" disabled={busy}
              onClick={() => void authenticate(() => loginBuyerAccount(BUYER_DEMO_CREDENTIALS.email, BUYER_DEMO_CREDENTIALS.password))}>
              Đăng nhập bằng tài khoản demo
            </button>
          )}
          <div style={{ marginTop: '0.85rem', textAlign: 'center', fontSize: '0.82rem' }}>
            <Link
              to="/login"
              onClick={close}
              style={{ color: '#2563eb', fontWeight: 700, textDecoration: 'none' }}
            >
              Mở trang đăng nhập đầy đủ &amp; Đăng nhập với Google →
            </Link>
          </div>
        </div>
      </div>
    </dialog>
  );
}
