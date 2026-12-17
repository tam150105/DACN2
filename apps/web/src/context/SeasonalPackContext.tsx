import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  fetchPublicPlatformConfig,
  type PublicPlatformUiThemePackDto,
  type UiThemePackMode,
} from '../services/catalogApi';

const STORAGE_KEY = 'mixi-ui-theme-pack-v1';
const USER_EFFECTS_KEY = 'mixi-xmas-effects-enabled-v1';

export const DEFAULT_UI_THEME_PACK: PublicPlatformUiThemePackDto = {
  pack: 'CHRISTMAS_2026',
  snowfallEnabled: true,
};

interface SeasonalPackContextValue {
  pack: UiThemePackMode;
  isChristmas: boolean;
  snowfallEnabled: boolean;
  userEffectsEnabled: boolean;
  effectsActive: boolean;
  toggleUserEffects: () => void;
  config: PublicPlatformUiThemePackDto;
  refreshPack: () => void;
}

const SeasonalPackContext = createContext<SeasonalPackContextValue>({
  pack: DEFAULT_UI_THEME_PACK.pack,
  isChristmas: true,
  snowfallEnabled: true,
  userEffectsEnabled: true,
  effectsActive: true,
  toggleUserEffects: () => {},
  config: DEFAULT_UI_THEME_PACK,
  refreshPack: () => {},
});

function readSeasonOverrideFromUrl(): PublicPlatformUiThemePackDto | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('season')?.toLowerCase();
  if (param === 'meta2026' || param === 'meta') {
    return { pack: 'META_2026', snowfallEnabled: false };
  }
  if (param === 'christmas' || param === 'noel') {
    return { pack: 'CHRISTMAS_2026', snowfallEnabled: true };
  }
  return null;
}

function readCachedPack(): PublicPlatformUiThemePackDto {
  const override = readSeasonOverrideFromUrl();
  if (override) return override;
  if (typeof window === 'undefined') return DEFAULT_UI_THEME_PACK;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UI_THEME_PACK;
    const parsed = JSON.parse(raw) as Partial<PublicPlatformUiThemePackDto>;
    if (parsed.pack === 'META_2026' || parsed.pack === 'CHRISTMAS_2026') {
      return {
        pack: parsed.pack,
        snowfallEnabled:
          typeof parsed.snowfallEnabled === 'boolean'
            ? parsed.snowfallEnabled
            : parsed.pack === 'CHRISTMAS_2026',
      };
    }
  } catch {
    // Ignore storage issues
  }
  return DEFAULT_UI_THEME_PACK;
}

function readUserEffectsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(USER_EFFECTS_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore storage issues
  }
  return true;
}

function syncDomSeason(cfg: PublicPlatformUiThemePackDto, userEffects: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isXmas = cfg.pack === 'CHRISTMAS_2026';
  root.dataset.season = isXmas ? 'christmas' : 'meta2026';
  root.dataset.snowfall = isXmas && cfg.snowfallEnabled && userEffects ? 'on' : 'off';
  root.dataset.xmasEffects = isXmas && userEffects ? 'on' : 'off';
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage issues
  }
}

export function SeasonalPackProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PublicPlatformUiThemePackDto>(readCachedPack);
  const [userEffectsEnabled, setUserEffectsEnabled] = useState<boolean>(readUserEffectsEnabled);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    syncDomSeason(config, userEffectsEnabled);
  }, [config, userEffectsEnabled]);

  useEffect(() => {
    let alive = true;
    const urlOverride = readSeasonOverrideFromUrl();
    if (!urlOverride) {
      void fetchPublicPlatformConfig().then((res) => {
        if (!alive || !res?.uiThemePack) return;
        const next: PublicPlatformUiThemePackDto = {
          pack:
            res.uiThemePack.pack === 'META_2026' || res.uiThemePack.pack === 'CHRISTMAS_2026'
              ? res.uiThemePack.pack
              : DEFAULT_UI_THEME_PACK.pack,
          snowfallEnabled: Boolean(res.uiThemePack.snowfallEnabled),
        };
        setConfig(next);
      });
    }

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<PublicPlatformUiThemePackDto>).detail;
      if (detail && (detail.pack === 'META_2026' || detail.pack === 'CHRISTMAS_2026')) {
        setConfig({
          pack: detail.pack,
          snowfallEnabled: Boolean(detail.snowfallEnabled),
        });
      } else {
        setReloadTick((n) => n + 1);
      }
    };

    window.addEventListener('mixi-ui-theme-pack-updated', onUpdated);
    return () => {
      alive = false;
      window.removeEventListener('mixi-ui-theme-pack-updated', onUpdated);
    };
  }, [reloadTick]);

  const toggleUserEffects = () => {
    setUserEffectsEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(USER_EFFECTS_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage issues
      }
      return next;
    });
  };

  const isChristmas = config.pack === 'CHRISTMAS_2026';
  const effectsActive = isChristmas && userEffectsEnabled;

  const value: SeasonalPackContextValue = {
    pack: config.pack,
    isChristmas,
    snowfallEnabled: isChristmas && config.snowfallEnabled && userEffectsEnabled,
    userEffectsEnabled,
    effectsActive,
    toggleUserEffects,
    config,
    refreshPack: () => setReloadTick((n) => n + 1),
  };

  return (
    <SeasonalPackContext.Provider value={value}>
      {children}
    </SeasonalPackContext.Provider>
  );
}

export function useSeasonalPack(): SeasonalPackContextValue {
  return useContext(SeasonalPackContext);
}
