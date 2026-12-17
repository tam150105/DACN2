import { TShirt } from '@phosphor-icons/react';
import { useSeasonalPack } from '../context/SeasonalPackContext';

export interface TikiFloatingDockProps {
  onOpenPromo: () => void;
  onOpenChat: () => void;
  onOpenTryOn: () => void;
}

export function TikiFloatingDock({
  onOpenPromo,
  onOpenChat,
  onOpenTryOn,
}: TikiFloatingDockProps) {
  const { isChristmas } = useSeasonalPack();
  return (
    <aside className="tiki-floating-dock" aria-label="Tiện ích nhanh MIXI">
      <button
        type="button"
        className="tiki-dock-promo"
        onClick={onOpenPromo}
        title="Lưu mã ưu đãi toàn sàn MIXI"
      >
        <img
          src={isChristmas ? '/tiki-ui/noel-promo-gift.png' : '/tiki-ui/promo-gift.png'}
          alt=""
          width={36}
          height={36}
        />
        <span>{isChristmas ? 'Quà Noel 100K' : 'Ưu đãi 100K'}</span>
      </button>

      <div className="tiki-dock-blue">
        <button
          type="button"
          className="tiki-dock-btn"
          onClick={onOpenChat}
          aria-label="Mở Trợ lý AI MIXI"
        >
          <img
            src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
            alt=""
            width={36}
            height={36}
            className="tiki-dock-mascot"
          />
          <span>Trợ lý</span>
        </button>

        <span className="tiki-dock-divider" aria-hidden="true" />

        <button
          type="button"
          className="tiki-dock-btn"
          onClick={onOpenTryOn}
          aria-label="Mở Phòng Thử Đồ Ảo AI"
        >
          <span className="tiki-dock-ico" aria-hidden="true">
            <TShirt size={24} weight="duotone" />
          </span>
          <span>Thử đồ</span>
        </button>
      </div>
    </aside>
  );
}
