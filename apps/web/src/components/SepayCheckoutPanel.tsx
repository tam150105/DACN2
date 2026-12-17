import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { ArrowClockwise, ArrowSquareOut, CheckCircle, QrCode } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { formatVnd } from '../services/catalogApi';
import { fetchSepayCheckout, type CheckoutResponseDto } from '../services/orderApi';

interface SepayCheckoutPanelProps {
  checkout: CheckoutResponseDto;
  token: string;
  onStatusChange: (checkout: CheckoutResponseDto) => void;
}

export function SepayCheckoutPanel({ checkout, token, onStatusChange }: SepayCheckoutPanelProps) {
  const { checkoutSession, sepayCheckout } = checkout;
  const paid = checkoutSession.paymentStatus === 'PAID';
  const canPay = Boolean(sepayCheckout) && !paid;
  const [checkRun, setCheckRun] = useState(0);
  const [checkFailed, setCheckFailed] = useState(false);

  useEffect(() => {
    if (!canPay) return;

    const controller = new AbortController();
    const expiresAt = Date.now() + 5 * 60_000;
    let checking = false;
    async function checkPayment() {
      if (checking || document.hidden || Date.now() >= expiresAt) return;
      checking = true;
      try {
        const snapshot = await fetchSepayCheckout(token, checkoutSession.id, controller.signal);
        if (controller.signal.aborted) return;
        setCheckFailed(false);
        onStatusChange(snapshot);
      } catch {
        if (!controller.signal.aborted) setCheckFailed(true);
      } finally {
        checking = false;
      }
    }

    void checkPayment();
    const timer = window.setInterval(checkPayment, 4_000);
    document.addEventListener('visibilitychange', checkPayment);
    window.addEventListener('focus', checkPayment);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkPayment);
      window.removeEventListener('focus', checkPayment);
    };
  }, [canPay, checkRun, checkoutSession.id, onStatusChange, token]);

  function startChecking() {
    setCheckRun((run) => run + 1);
  }

  return (
    <section className="sepay-checkout-panel" aria-labelledby="sepay-checkout-title">
      <header className="sepay-checkout-header">
        <span className="checkout-section-icon" aria-hidden="true">
          {paid ? <CheckCircle size={23} weight="fill" /> : <QrCode size={23} weight="duotone" />}
        </span>
        <span className="sepay-checkout-title">
          <Heading level={2} id="sepay-checkout-title">Thanh toán qua SePay</Heading>
          <span>Chuyển khoản ngân hàng</span>
        </span>
        <strong className="sepay-checkout-amount">{formatVnd(checkoutSession.totalPayableAmount)}</strong>
      </header>
      <p className="sepay-checkout-status" role="status" aria-atomic="true">
        <strong>{paid ? 'Đã thanh toán' : canPay ? 'Chờ thanh toán' : 'Phiên thanh toán không khả dụng'}</strong>
        {paid && <span>SePay đã xác nhận giao dịch.</span>}
        {canPay && (checkFailed
          ? <span>Chưa cập nhật được trạng thái. Hãy kiểm tra lại sau.</span>
          : <span>Mã QR mở trong tab SePay. Trạng thái đơn hàng sẽ cập nhật tại đây sau khi SePay xác nhận.</span>)}
      </p>
      {sepayCheckout && canPay && (
        <form className="sepay-checkout-actions" action={sepayCheckout.url} method="post" target="_blank" rel="noopener noreferrer" onSubmit={startChecking}>
          {Object.entries(sepayCheckout.fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <Button type="submit" variant="primary" label="Mở mã QR SePay" icon={<ArrowSquareOut aria-hidden="true" />} />
          <button className="btn-outline" type="button" onClick={startChecking}>
            <ArrowClockwise size={17} aria-hidden="true" /> Kiểm tra lại
          </button>
        </form>
      )}
    </section>
  );
}
