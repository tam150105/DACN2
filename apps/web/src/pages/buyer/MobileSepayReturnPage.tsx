import { Heading } from '@astryxdesign/core/Heading';
import { Link, useSearchParams } from 'react-router-dom';
import '../../styles/purchase.css';

export function MobileSepayReturnPage() {
  const [params] = useSearchParams();
  const session = params.get('checkout') ?? '';
  const validSession = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(session);
  const query = '?checkout=' + encodeURIComponent(session);

  return (
    <main className="purchase-page">
      <section className="purchase-content purchase-empty">
        <Heading level={1}>Quay lại Muala</Heading>
        <p>Đang dùng Expo Go? Đóng tab thanh toán để quay lại app và xem trạng thái đơn.</p>
        {validSession && (
          <a className="btn-primary-accent purchase-sign-in" href={'muala://payments/sepay/return' + query}>
            Mở app Muala đã cài
          </a>
        )}
        <Link className="btn-outline" to={validSession ? '/checkout?paymentSession=' + encodeURIComponent(session) : '/orders'}>
          Xem trên web
        </Link>
      </section>
    </main>
  );
}
