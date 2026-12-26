import { useSyncExternalStore } from 'react';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';
import { ShortLabel } from './ShortLabel.js';

/** The theme: the reviewer's choice, kept in this browser, else the system's. `public/theme.js`
    applies a stored choice before the first paint (the CSP allows no inline script); tokens.css
    reads it from `data-theme` on the root element. */
export type Theme = 'light' | 'dark';

export const THEMES: { id: Theme; label: string }[] = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

export const THEME_KEY = 'beetle-design.theme';
const CHANGED = 'beetle-design:theme';
const LIGHT = '(prefers-color-scheme: light)';

const media = (): MediaQueryList | undefined =>
  typeof window.matchMedia === 'function' ? window.matchMedia(LIGHT) : undefined;

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';

function shownTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (isTheme(chosen)) return chosen;
  return media()?.matches ? 'light' : 'dark';
}

function subscribe(changed: () => void): () => void {
  const system = media();
  // Another tab chose a theme: follow it here too.
  const stored = (event: StorageEvent) => {
    if (event.key !== THEME_KEY) return;
    if (isTheme(event.newValue)) document.documentElement.dataset.theme = event.newValue;
    else delete document.documentElement.dataset.theme;
    changed();
  };
  system?.addEventListener('change', changed);
  window.addEventListener(CHANGED, changed);
  window.addEventListener('storage', stored);
  return () => {
    system?.removeEventListener('change', changed);
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener('storage', stored);
  };
}

/** Chooses a theme. A browser that refuses storage still switches for this page. */
export function chooseTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is off or full: the choice lasts until the page reloads.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, shownTheme, () => 'dark');
}

/** The theme button: a sun in the dark theme, a moon in the light one. */
export function ThemeButton() {
  const theme = useTheme();
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} theme`;
  return (
    <button type="button" className="icon-btn" aria-label={label} {...tip(label)} onClick={() => chooseTheme(next)}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      <ShortLabel text="Theme" />
    </button>
  );
}
