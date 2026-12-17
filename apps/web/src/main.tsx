import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import { Theme } from '@astryxdesign/core/theme';
import { defaultThemeSlug, themes } from './astryx-themes';
import { SeasonalPackProvider } from './context/SeasonalPackContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import App from './App';
import './styles/buyer.css';
import './styles/dark-mode.css';
import './styles/meta-2026-ui.css';

function ThemedApp() {
  const { theme } = useTheme();
  return (
    <Theme theme={themes[defaultThemeSlug]} mode={theme}>
      <App />
    </Theme>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <SeasonalPackProvider>
        <ThemedApp />
      </SeasonalPackProvider>
    </ThemeProvider>
  </StrictMode>,
);
