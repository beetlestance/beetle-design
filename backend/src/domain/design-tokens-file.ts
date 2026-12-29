/* A design's tokens in the Design Tokens format (2025.10, designtokens.org), for a handoff: one file
   for each skin, holding every token as that skin has it. A dotted name is nested groups, a pointer
   stays a reference, and a value the format has no type for (such as `50%`) is kept as written under
   `$extensions`, as is what points at it. Pure. */
import { aliasOf } from '@beetle-design/contracts';

const EXTENSION = 'io.github.beetlestance.beetle-design';

type Typed = { $type: string; $value: unknown };
type Token = Typed | { $value: string };
type Group = { [name: string]: Group | Token | unknown };

const NUMBER = '-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';

function dimension(value: string): { value: number; unit: 'px' | 'rem' } | undefined {
  const found = new RegExp(`^(${NUMBER})(px|rem)$`).exec(value);
  if (found) return { value: Number(found[1]), unit: found[2] as 'px' | 'rem' };
  return value === '0' ? { value: 0, unit: 'px' } : undefined;
}

function hexColor(value: string): unknown {
  const found = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value)?.[1];
  if (!found) return undefined;
  const long = found.length < 6 ? [...found].map((c) => c + c).join('') : found;
  const channel = (at: number) => parseInt(long.slice(at, at + 2), 16) / 255;
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return {
    colorSpace: 'srgb',
    components: [0, 2, 4].map((at) => round(channel(at))),
    ...(long.length === 8 && { alpha: round(channel(6)) }),
    hex: `#${long.slice(0, 6).toLowerCase()}`,
  };
}

/** `rgb()`, `hsl()` and `oklch()`, with commas or with spaces and a `/`. */
function functionColor(value: string): unknown {
  const found = /^(rgb|rgba|hsl|hsla|oklch)\(\s*([^()]*?)\s*\)$/i.exec(value);
  if (!found) return undefined;
  const space = (found[1] as string).toLowerCase().replace(/a$/, '');
  const parts = (found[2] as string).split(/[\s,/]+/);
  if (parts.length < 3 || parts.length > 4) return undefined;
  const read = (part: string, whole: number) => {
    const percent = part.endsWith('%');
    const n = Number(percent ? part.slice(0, -1) : part.replace(/deg$/, ''));
    return Math.round((percent ? (n / 100) * whole : n) * 10000) / 10000;
  };
  const whole = { rgb: [255, 255, 255], hsl: [360, 100, 100], oklch: [1, 0.4, 360] }[space] as number[];
  const raw = parts.slice(0, 3).map((part, i) => read(part, whole[i] as number));
  const components = space === 'rgb' ? raw.map((n) => Math.round((n / 255) * 10000) / 10000) : raw;
  const alpha = parts[3] === undefined ? 1 : read(parts[3], 1);
  if ([...components, alpha].some((n) => !Number.isFinite(n))) return undefined;
  return { colorSpace: space === 'rgb' ? 'srgb' : space, components, ...(alpha < 1 && { alpha }) };
}

const EASINGS: Readonly<Record<string, readonly number[]>> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};

function easing(value: string): readonly number[] | undefined {
  if (Object.hasOwn(EASINGS, value)) return EASINGS[value];
  const found = /^cubic-bezier\(([^()]*)\)$/.exec(value)?.[1]?.split(',').map(Number);
  return found?.length === 4 && found.every(Number.isFinite) ? found : undefined;
}

/** Splits at the commas, or the spaces, that are in no brackets. */
const split = (value: string, at: ',' | ' ') =>
  value.split(at === ',' ? /,(?![^()]*\))/ : /\s+(?![^()]*\))/).map((part) => part.trim());

function shadowLayer(value: string): unknown {
  const words = split(value, ' ').filter(Boolean);
  const inset = words.includes('inset');
  const lengths = words.map(dimension).filter((d) => d !== undefined);
  const colors = words.flatMap((word) => hexColor(word) ?? functionColor(word) ?? []);
  const known = lengths.length + colors.length + (inset ? 1 : 0);
  if (known !== words.length || colors.length !== 1 || lengths.length < 2 || lengths.length > 4) return undefined;
  const none = { value: 0, unit: 'px' };
  const [offsetX, offsetY, blur = none, spread = none] = lengths;
  return { color: colors[0], offsetX, offsetY, blur, spread, ...(inset && { inset }) };
}

function shadow(value: string): unknown {
  const layers = split(value, ',').map(shadowLayer);
  if (layers.some((layer) => layer === undefined)) return undefined;
  return layers.length === 1 ? layers[0] : layers;
}

function families(name: string, value: string): string[] | undefined {
  if (!/^font\b.*(family|body|ui|code|mono|heading|display|sans|serif)/.test(name)) return undefined;
  if (!/[a-z]/i.test(value) || /[(){}]/.test(value)) return undefined;
  return split(value, ',').map((family) => family.replace(/^(["'])(.*)\1$/, '$2'));
}

function plainNumber(name: string, value: string): Typed | undefined {
  if (!new RegExp(`^${NUMBER}$`).test(value)) return undefined;
  const n = Number(value);
  return { $type: name.includes('weight') && n >= 1 && n <= 1000 ? 'fontWeight' : 'number', $value: n };
}

/** The value with its type; undefined where the format has none for it. */
function typed(name: string, value: string): Typed | undefined {
  const time = new RegExp(`^(${NUMBER})(ms|s)$`).exec(value);
  if (time) return { $type: 'duration', $value: { value: Number(time[1]), unit: time[2] } };
  const number = plainNumber(name, value);
  if (number) return number;
  const readers: [string, unknown][] = [
    ['dimension', dimension(value)],
    ['color', hexColor(value) ?? functionColor(value)],
    ['cubicBezier', easing(value)],
    ['shadow', shadow(value)],
    ['fontFamily', families(name, value)],
  ];
  const found = readers.find(([, read]) => read !== undefined);
  return found && { $type: found[0], $value: found[1] };
}

/** The names that are written as tokens: those with a type, and those that point at one. */
function writable(set: ReadonlyMap<string, string>): Map<string, Token> {
  const out = new Map<string, Token>();
  const add = (name: string, seen: ReadonlySet<string>): boolean => {
    if (out.has(name)) return true;
    const value = set.get(name);
    if (value === undefined || seen.has(name)) return false;
    const to = aliasOf(value);
    if (to === undefined) {
      const token = typed(name, value);
      if (token) out.set(name, token);
      return token !== undefined;
    }
    const found = add(to, new Set([...seen, name]));
    if (found) out.set(name, { $value: value });
    return found;
  };
  for (const name of set.keys()) add(name, new Set());
  return out;
}

/** A token whose name is also a group's is that group's `$root`, and is pointed at as such. */
function tree(tokens: ReadonlyMap<string, Token>): Group {
  const groups = new Set([...tokens.keys()].flatMap((name) => prefixes(name)));
  const path = (name: string) => (groups.has(name) ? `${name}.$root` : name);
  const root: Group = {};
  for (const [name, token] of tokens) {
    const keys = path(name).split('.');
    let at = root;
    for (const key of keys.slice(0, -1)) at = (at[key] ??= {}) as Group;
    const to = '$type' in token ? undefined : aliasOf(token.$value as string);
    at[keys.at(-1) as string] = to === undefined ? token : { $value: `{${path(to)}}` };
  }
  return root;
}

const prefixes = (name: string) => {
  const keys = name.split('.');
  return keys.slice(1).map((_, i) => keys.slice(0, i + 1).join('.'));
};

/** One skin's tokens as the text of a `.tokens.json` file. */
export function designTokensFile(values: Readonly<Record<string, string>>): string {
  const set = new Map(Object.entries(values));
  const tokens = writable(set);
  const left = Object.fromEntries([...set].filter(([name]) => !tokens.has(name)));
  const file = {
    ...(Object.keys(left).length > 0 && { $extensions: { [EXTENSION]: { css: left } } }),
    ...tree(tokens),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}
