import { Moon, Sun } from '@phosphor-icons/react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  showLabel?: boolean;
  className?: string;
}

export function ThemeToggleButton({
  compact = false,
  showLabel = false,
  className = '',
}: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';

  return (
    <button
      type="button"
      className={`zendo-theme-toggle ${compact ? 'is-compact' : ''} ${showLabel ? 'has-label' : ''} ${className}`.trim()}
      onClick={(e) => toggleTheme(e)}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
    >
      <span className="zendo-theme-toggle-icon" aria-hidden="true">
        {isDark ? <Sun size={18} weight="fill" /> : <Moon size={18} weight="duotone" />}
      </span>
      {showLabel && (
        <span className="zendo-theme-toggle-label">{isDark ? 'Sáng' : 'Tối'}</span>
      )}
    </button>
  );
}
