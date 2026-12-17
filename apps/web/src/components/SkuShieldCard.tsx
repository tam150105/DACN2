import { ShieldCheck, ShieldWarning } from '@phosphor-icons/react';
import {
  resolveProductSkuShield,
  SPRINT3_ASPECT_LABELS_VI,
  PublicProductDto,
} from '../services/catalogApi';

interface SkuShieldCardProps {
  product: PublicProductDto;
  compact?: boolean;
}

/**
 * Displays the 2-state Smart Fit / Skin Shield (`D-044`):
 * - SAFE (Green): majority praised sensitive aspects, `< 2` negative complaints
 * - WARNING (Yellow): `>= 2` negative complaints on category sensitive aspect
 */
export function SkuShieldCard({ product, compact = false }: SkuShieldCardProps) {
  const shield = resolveProductSkuShield(product);
  const isWarning = shield.status === 'WARNING';
  const aspectLabel =
    SPRINT3_ASPECT_LABELS_VI[shield.affectedAspect] ?? shield.affectedAspect;

  return (
    <aside
      className={`sku-shield-box ${isWarning ? 'is-warning' : 'is-safe'} ${
        compact ? 'is-compact' : ''
      }`}
      aria-label={`Khiên chọn phân loại: ${isWarning ? 'Cảnh báo' : 'An toàn'}`}
    >
      <div className="sku-shield-icon-col" aria-hidden="true">
        {isWarning ? (
          <ShieldWarning size={22} weight="fill" />
        ) : (
          <ShieldCheck size={22} weight="fill" />
        )}
      </div>

      <div className="sku-shield-body">
        <div className="sku-shield-top-row">
          <span className={`sku-shield-pill ${isWarning ? 'is-warning' : 'is-safe'}`}>
            {isWarning
              ? 'Lưu ý chọn phân loại'
              : 'Khiên xanh · An toàn'}
          </span>
          <span className="sku-shield-aspect-chip">
            {aspectLabel}: {shield.positiveCount} khen · {shield.negativeCount} góp ý
          </span>
        </div>

        <strong className="sku-shield-title">{shield.title}</strong>
        <p className="sku-shield-msg">{shield.message}</p>
      </div>
    </aside>
  );
}
