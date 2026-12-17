import { useRef, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  spotlightColor?: string;
}

/**
 * Lightweight 21st.dev / React-Bits inspired interactive spotlight card
 * with a soft sky-blue hover aura that degrades gracefully under reduced motion.
 */
export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(37, 99, 235, 0.09)',
  style,
  onMouseMove,
  ...rest
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
      el.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
    }
    onMouseMove?.(event);
  };

  return (
    <div
      ref={cardRef}
      className={`zendo-spotlight-card ${className}`.trim()}
      style={
        {
          '--spot-color': spotlightColor,
          ...style,
        } as CSSProperties
      }
      onMouseMove={handleMouseMove}
      {...rest}
    >
      {children}
    </div>
  );
}
