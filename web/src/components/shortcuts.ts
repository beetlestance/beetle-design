/* The single-character shortcuts and the reviewer's settings for them (viewer accessibility
   plan, WCAG 2.1.4): each can be turned off or, for a letter shortcut, given another letter;
   all of them can be turned off at once, and then Alt+Shift with the same key (Option+Shift on
   a Mac) does the same. Pure: the stored settings and the key handlers use it. */

export type ShortcutGroup = 'Move' | 'Review' | 'View' | 'Compare' | 'Matrix';

export interface Shortcut {
  id: string;
  label: string;
  group: ShortcutGroup;
  /** The keys by their default name, as key maps and hover labels name them. */
  keys: string[];
  /** One letter that can be changed; otherwise a fixed set of keys, only turned on or off. */
  remap: boolean;
  /** How a fixed set is shown in the list. */
  shown?: string;
}

const one = (id: string, key: string, label: string, group: ShortcutGroup): Shortcut => ({
  id,
  label,
  group,
  keys: [key],
  remap: true,
});

export const SHORTCUTS: Shortcut[] = [
  one('next', 'j', 'Next state', 'Move'),
  one('previous', 'k', 'Previous state', 'Move'),
  one('list', 'l', 'All or open comments', 'Move'),
  { id: 'screens', label: 'Screens', group: 'Move', keys: ['1', '2', '3', '4'], remap: false, shown: '1–4' },
  one('approve', 'a', 'Approve', 'Review'),
  one('comment', 'c', 'New comment', 'Review'),
  one('inspect', 'd', 'Inspect', 'Review'),
  one('play', 'r', 'Play', 'Review'),
  one('playBack', 'u', 'Back, in Play', 'Review'),
  one('playRestart', 'o', 'Restart, in Play', 'Review'),
  one('playReplay', 'y', 'Replay the last move', 'Review'),
  one('playFull', 'm', 'Full screen, in Play', 'Review'),
  one('playShow', 'n', 'Show the next step, in Play', 'Review'),
  one('comments', 't', 'Comments', 'Review'),
  one('checks', 'h', 'Findings', 'Review'),
  one('export', 'e', 'Export comments', 'Review'),
  one('skin', 's', 'Next theme', 'View'),
  one('viewport', 'v', 'Next viewport', 'View'),
  one('surround', 'g', 'Surround', 'View'),
  one('focus', 'f', 'Focus mode', 'View'),
  one('pin', 'p', 'Pin the bar', 'View'),
  {
    id: 'zoom',
    label: 'Zoom and size',
    group: 'View',
    keys: ['+', '=', '-', '0', 'Shift+0'],
    remap: false,
    shown: '+ − 0',
  },
  one('guide', '?', 'Guide', 'View'),
  one('compare', 'b', 'Next comparison', 'Compare'),
  one('filters', '/', 'Filters', 'Matrix'),
  one('magnifier', 'z', 'Magnifier', 'Matrix'),
];

export interface ShortcutSettings {
  /** Single keys on; off, the Alt+Shift alternatives work instead. */
  single: boolean;
  /** Shortcuts turned off, by id. */
  off: string[];
  /** Changed letters, by id. */
  keys: Record<string, string>;
}

export const DEFAULT_SETTINGS: ShortcutSettings = { single: true, off: [], keys: {} };

const byId = new Map(SHORTCUTS.map((s) => [s.id, s]));

export const isLetter = (key: string) => /^[a-z]$/.test(key);

/** The keys a shortcut answers to now. */
export function currentKeys(s: Shortcut, settings: ShortcutSettings): string[] {
  return s.remap ? [settings.keys[s.id] ?? (s.keys[0] as string)] : s.keys;
}

/** The shortcut that has this key now, if any (turned off or not). */
export function ownerOf(key: string, settings: ShortcutSettings, except?: string): Shortcut | undefined {
  return SHORTCUTS.find((s) => s.id !== except && currentKeys(s, settings).includes(key));
}

export type RemapResult = { ok: true } | { ok: false; reason: string };

/** Whether `key` can become shortcut `id`'s key: a letter no other shortcut has. */
export function checkRemap(id: string, key: string, settings: ShortcutSettings): RemapResult {
  if (!isLetter(key)) return { ok: false, reason: 'Use a letter, a to z.' };
  const taken = ownerOf(key, settings, id);
  return taken ? { ok: false, reason: `${key} is used by ${taken.label}; choose another.` } : { ok: true };
}

/** Stored settings are checked like any input. Unknown ids and keys that are not letters are
    dropped, and so is a change to a key that another shortcut has. */
function parseOff(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && byId.has(id)))];
}

function parseKeys(value: unknown): Record<string, string> {
  const keys: Record<string, string> = {};
  if (typeof value !== 'object' || value === null) return keys;
  for (const [id, key] of Object.entries(value)) {
    if (byId.get(id)?.remap && typeof key === 'string' && isLetter(key)) keys[id] = key;
  }
  return keys;
}

export function parseSettings(raw: unknown): ShortcutSettings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SETTINGS;
  const value = raw as Partial<Record<keyof ShortcutSettings, unknown>>;
  const settings = { single: value.single !== false, off: parseOff(value.off), keys: parseKeys(value.keys) };
  let keys = settings.keys;
  // Dropping one gives a shortcut its own key back, which another may have been given.
  for (;;) {
    const at = { ...settings, keys };
    const shared = Object.keys(keys).find((id) => ownerOf(keys[id] as string, at, id));
    if (shared === undefined) return at;
    keys = Object.fromEntries(Object.entries(keys).filter(([id]) => id !== shared));
  }
}

/** The key a press names, as key maps name them: arrows stand for j and k, and the 0 key goes by
    its place, as Shift+0 types a different character on each layout. */
const ALIASES: Record<string, string> = { ArrowRight: 'j', ArrowLeft: 'k' };

/** With Alt+Shift, `event.key` depends on the layout (Option+Shift on a Mac types other
    characters), so the alternatives go by the key's place, `event.code`. */
function charsOfCode(code: string): string[] {
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter) return [letter.toLowerCase()];
  const digit = /^Digit([0-9])$/.exec(code)?.[1];
  if (digit) return [digit];
  return { Slash: ['?', '/'], Equal: ['+', '='], Minus: ['-'] }[code] ?? [];
}

export interface Press {
  key: string;
  code: string;
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/** The default name of the shortcut that has `key` now and is on. */
function actionOf(key: string, settings: ShortcutSettings): string | undefined {
  const s = ownerOf(key, settings);
  if (!s || settings.off.includes(s.id)) return undefined;
  return s.remap ? s.keys[0] : key;
}

/** Alt+Shift with a key: the shortcuts that key's place could name. */
function alternatives(code: string, settings: ShortcutSettings): string[] {
  const names = charsOfCode(code).map((c) => actionOf(c, settings));
  return [...new Set(names.filter((n): n is string => n !== undefined))];
}

function nameOf(press: Press): string {
  if (press.code === 'Digit0') return press.shiftKey ? 'Shift+0' : '0';
  return press.key;
}

const isCharacter = (name: string) => name.length === 1 || name === 'Shift+0';

/** What a key press asks for, by default key names, most likely first: a key map runs the first
    it has. Ctrl and ⌘ are the browser's; Alt+Shift only stands in while single keys are off. */
export function resolvePress(press: Press, settings: ShortcutSettings): string[] {
  if (press.ctrlKey || press.metaKey) return [];
  if (press.altKey) return press.shiftKey && !settings.single ? alternatives(press.code, settings) : [];
  const alias = ALIASES[press.key];
  if (alias) return [alias];
  const name = nameOf(press);
  if (!isCharacter(name)) return [name];
  const action = settings.single ? actionOf(name, settings) : undefined;
  return action ? [action] : [];
}

/** How a default key is pressed now, as key caps: the changed letter, Alt and Shift before it
    while single keys are off, or nothing when it is off (Shift+0 has no Alt+Shift form).
    Keys that are not single characters (arrows, Escape) stay as they are. */
export function keyCaps(key: string, settings: ShortcutSettings): string[] | undefined {
  const s = SHORTCUTS.find((x) => x.keys.includes(key));
  if (!s) return [key];
  if (settings.off.includes(s.id)) return undefined;
  const now = s.remap ? (currentKeys(s, settings)[0] as string) : key;
  if (settings.single) return [now];
  return key === 'Shift+0' ? undefined : ['Alt', 'Shift', now];
}

/** `aria-keyshortcuts` names for a default key, as it is pressed now. */
export function ariaKey(key: string, settings: ShortcutSettings): string | undefined {
  const caps = keyCaps(key, settings);
  if (!caps || caps.length === 1) return caps?.[0];
  return caps.map((c) => (c.length === 1 ? c.toUpperCase() : c)).join('+');
}
