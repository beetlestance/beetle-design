/* Two help settings kept in this browser: the keyboard shortcuts and Show labels. Read from
   localStorage when asked (a cached value per stored text), so every reader sees the same
   settings; another tab's change is followed. A browser that refuses storage keeps them for
   this page. */
import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, parseSettings, type ShortcutSettings } from './shortcuts.js';

export const SHORTCUTS_KEY = 'beetle-design.shortcuts';
export const LABELS_KEY = 'beetle-design.labels';
const CHANGED = 'beetle-design:settings';

/** Kept here when storage refuses them. */
const memory = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function writeRaw(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is off or full: the setting lasts until the page reloads.
  }
  window.dispatchEvent(new Event(CHANGED));
}

let cached: { raw: string | null; value: ShortcutSettings } = { raw: null, value: DEFAULT_SETTINGS };

/** The shortcut settings now: checked, defaults for anything unreadable. */
export function shortcutSettings(): ShortcutSettings {
  const raw = readRaw(SHORTCUTS_KEY);
  if (raw === cached.raw) return cached.value;
  let value: ShortcutSettings;
  try {
    value = raw === null ? DEFAULT_SETTINGS : parseSettings(JSON.parse(raw));
  } catch {
    value = DEFAULT_SETTINGS;
  }
  cached = { raw, value };
  return value;
}

export function saveShortcuts(settings: ShortcutSettings) {
  writeRaw(SHORTCUTS_KEY, JSON.stringify(settings));
}

export const labelsOn = (): boolean => readRaw(LABELS_KEY) === 'on';

export function setLabels(on: boolean) {
  writeRaw(LABELS_KEY, on ? 'on' : 'off');
}

function subscribe(changed: () => void): () => void {
  const stored = (event: StorageEvent) => {
    if (event.key === SHORTCUTS_KEY || event.key === LABELS_KEY || event.key === null) changed();
  };
  window.addEventListener(CHANGED, changed);
  window.addEventListener('storage', stored);
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener('storage', stored);
  };
}

export const useShortcutSettings = (): ShortcutSettings =>
  useSyncExternalStore(subscribe, shortcutSettings, () => DEFAULT_SETTINGS);

export const useLabels = (): boolean => useSyncExternalStore(subscribe, labelsOn, () => false);

/** While the Keyboard shortcuts dialog is open, the screens' shortcuts wait: it owns the keyboard. */
let editing = false;
export const shortcutsPaused = () => editing;
export function pauseShortcuts(on: boolean) {
  editing = on;
}
