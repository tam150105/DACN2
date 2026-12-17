import {
  ArrowRight,
  Sparkle,
} from '@phosphor-icons/react';
import { useSeasonalPack } from '../context/SeasonalPackContext';

export interface BuyerAiStudioStripProps {
  compareCount: number;
  onOpenTryOn: () => void;
  onOpenVisualSearch: () => void;
  onOpenChat: (prompt?: string) => void;
  onOpenCompare: () => void;
}

const QUICK_STARTER_PROMPTS = [
  { label: 'Áo thun nam dưới 300k', prompt: 'Gợi ý áo thun nam đẹp, đánh giá uy tín dưới 300.000đ trên MIXI' },
  { label: 'Skincare cho da dầu', prompt: 'Gợi ý routine skincare cho da dầu nhạy cảm dưới 400.000đ có review thật tốt' },
  { label: 'Son lì giữ màu', prompt: 'Gợi ý son lì bám màu tốt dưới 300.000đ được khách khen nhiều nhất' },
];

export function BuyerAiStudioStrip({
  compareCount,
  onOpenTryOn,
  onOpenVisualSearch,
  onOpenChat,
  onOpenCompare,
}: BuyerAiStudioStripProps) {
  const { isChristmas } = useSeasonalPack();
  return (
    <section
      className="mixi-ai-studio"
      aria-labelledby="mixi-ai-studio-title"
    >
      <div className="mixi-ai-studio-head">
        <div className="mixi-ai-studio-title-group">
          <span className="mixi-ai-studio-kicker">
            <Sparkle size={12} weight="fill" aria-hidden="true" />
            <span>MIXI AI STUDIO</span>
          </span>
          <h2 id="mixi-ai-studio-title">Trải nghiệm mua sắm thông minh cùng AI</h2>
        </div>

        <div className="mixi-ai-studio-prompts" role="group" aria-label="Hỏi nhanh Trợ lý AI">
          <span className="mixi-ai-prompts-label">Thử hỏi nhanh:</span>
          {QUICK_STARTER_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              className="mixi-ai-starter-chip"
              onClick={() => onOpenChat(item.prompt)}
            >
              <Sparkle size={12} weight="duotone" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mixi-ai-studio-grid">
        <button
          type="button"
          className="mixi-ai-card is-tryon"
          onClick={onOpenTryOn}
        >
          <div className="mixi-ai-card-top">
            <span className="mixi-ai-card-icon is-clay-slot" aria-hidden="true">
              <img src="/tiki-ui/meta-shortcut-tryon.png" alt="" width={34} height={34} />
            </span>
            <span className="mixi-ai-card-badge">Nano Banana 2.1</span>
          </div>
          <div className="mixi-ai-card-body">
            <strong>Phòng Thử Đồ Ảo AI</strong>
            <p>Phối 1–3 món Thời trang lên dáng thật hoặc so sánh A vs B.</p>
          </div>
          <span className="mixi-ai-card-cta">
            <span>Mặc thử ngay</span>
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          className="mixi-ai-card is-visual"
          onClick={onOpenVisualSearch}
        >
          <div className="mixi-ai-card-top">
            <span className="mixi-ai-card-icon is-clay-slot" aria-hidden="true">
              <img src="/tiki-ui/meta-shortcut-visual.png" alt="" width={34} height={34} />
            </span>
            <span className="mixi-ai-card-badge">YOLOv8n + CLIP</span>
          </div>
          <div className="mixi-ai-card-body">
            <strong>Tìm đồ bằng Ảnh</strong>
            <p>Tải ảnh món bạn thích, AI tự cắt chủ thể và tìm mẫu tương tự.</p>
          </div>
          <span className="mixi-ai-card-cta">
            <span>Quét ảnh tìm mẫu</span>
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          className="mixi-ai-card is-chat"
          onClick={() => onOpenChat()}
        >
          <div className="mixi-ai-card-top">
            <span className="mixi-ai-card-icon is-clay-slot" aria-hidden="true">
              <img
                src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
                alt=""
                width={34}
                height={34}
              />
            </span>
            <span className="mixi-ai-card-badge">Harness 7 lớp</span>
          </div>
          <div className="mixi-ai-card-body">
            <strong>Trợ lý Tư vấn &amp; Phối đồ</strong>
            <p>Hỏi chọn size, kiểm định đánh giá thật, săn voucher &amp; tồn kho.</p>
          </div>
          <span className="mixi-ai-card-cta">
            <span>Hỏi AI ngay</span>
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          className="mixi-ai-card is-compare"
          onClick={onOpenCompare}
        >
          <div className="mixi-ai-card-top">
            <span className="mixi-ai-card-icon is-clay-slot" aria-hidden="true">
              <img src="/tiki-ui/meta-shortcut-compare.png" alt="" width={34} height={34} />
            </span>
            <span className={`mixi-ai-card-badge ${compareCount > 0 ? 'is-live' : ''}`}>
              {compareCount > 0 ? `Đang chọn ${compareCount}/3` : 'Radar 7 trục'}
            </span>
          </div>
          <div className="mixi-ai-card-body">
            <strong>Bàn Cân AI Đối Đầu</strong>
            <p>Đặt 2–3 mẫu cùng ngành lên bàn cân BamiBERT chốt mẫu tối ưu.</p>
          </div>
          <span className="mixi-ai-card-cta">
            <span>{compareCount >= 2 ? 'Xem kết quả so sánh' : 'Mở bàn cân AI'}</span>
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
}
