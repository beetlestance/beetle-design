/* What an animation's keyframes really change. One that ends where it began, as written or only as
   rounded (a box measured a pixel off), and one of custom properties alone, moves nothing. */

const OWN = new Set(['offset', 'computedOffset', 'easing', 'composite']);
/** What `none` stands for. */
const AT_REST: Record<string, string> = { translate: '0px', rotate: '0deg', scale: '1' };
/** How far a measured box may be off and still be where it was, in pixels. */
const ROUNDED = 2;
const NUMBER = /-?(?:\d*\.)?\d+(?:e-?\d+)?(?:px|%|[a-z]+)?/g;

export const effectOf = (animation: Animation) =>
  animation.effect instanceof KeyframeEffect ? animation.effect : undefined;

const VIEW = /^::view-transition-(group|image-pair|old|new)\((.*)\)$/;

/** Which part of a view transition an animation is of, and by which name. */
export function viewOf(animation: Animation): { layer: string; name: string } | undefined {
  const found = VIEW.exec(effectOf(animation)?.pseudoElement ?? '');
  return found ? { layer: found[1] as string, name: found[2] as string } : undefined;
}

function matrixOf(value: string): Float64Array | undefined {
  try {
    const written = value.replace(/(^|[(,\s])-?0(\.0+)?%/g, '$10px');
    return (written === 'none' ? new DOMMatrix() : new DOMMatrix(written)).toFloat64Array();
  } catch {
    // A share of the element's own size has no matrix without it.
    return undefined;
  }
}

/** The 13th to 15th of a matrix are how far it moves, in pixels. */
const sameMatrix = (a: Float64Array, b: Float64Array, off: number) =>
  a.every((n, i) => Math.abs(n - (b[i] as number)) <= (i >= 12 && i <= 14 ? off : 0.005));

function sameNumbers(a: string, b: string, off: number): boolean {
  if (a.replace(NUMBER, '#') !== b.replace(NUMBER, '#')) return false;
  const others = b.match(NUMBER) ?? [];
  return (a.match(NUMBER) ?? []).every((one, i) => {
    const other = others[i] as string;
    const gap = Math.abs(Number.parseFloat(one) - Number.parseFloat(other));
    return gap <= (one.endsWith('px') && other.endsWith('px') ? off : 0.005);
  });
}

function same(property: string, a: string, b: string, off: number): boolean {
  if (a === b) return true;
  const [from, to] = [a, b].map((v) => (v === 'none' ? (AT_REST[property] ?? v) : v)) as [string, string];
  if (property !== 'transform') return sameNumbers(from, to, off);
  const [was, is] = [matrixOf(from), matrixOf(to)];
  return was && is ? sameMatrix(was, is, off) : false;
}

export interface Keyed {
  /** The properties that change, as CSS names them. */
  properties: string[];
  /** "0 → 1", of one property that says it shortly; else empty. */
  change: string;
  easing: string;
}

const dashed = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Whether the keyframes leave a property where it is. */
function stays(frames: ComputedKeyframe[], key: string, off: number): boolean {
  const values = frames.map((f) => f[key]).filter((v) => v !== undefined && v !== null);
  const [first, ...rest] = values.map(String);
  // One value alone runs from or to what the element has, which is not told here.
  return rest.length > 0 && rest.every((v) => same(key, first as string, v, off));
}

function changeOf(frames: ComputedKeyframe[], keys: string[]): string {
  const [key] = keys;
  if (!key || keys.length > 1) return '';
  const said = [frames[0]?.[key], frames.at(-1)?.[key]].map((v) => String(v ?? ''));
  return said.some((v) => v === '' || v.length > 20) ? '' : said.join(' → ');
}

export function keyed(animation: Animation): Keyed {
  const frames = effectOf(animation)?.getKeyframes() ?? [];
  // The browser's own morph of a box: its numbers are measured ones, and its transform is its place.
  const morph = viewOf(animation)?.layer === 'group';
  const keys = [...new Set(frames.flatMap((f) => Object.keys(f)))].filter((key) => {
    if (OWN.has(key) || key.startsWith('--') || key === 'mixBlendMode') return false;
    return !stays(frames, key, morph || /width|height/.test(key) ? ROUNDED : 0.5);
  });
  // A CSS animation holds its easing on its keyframes, a transition on its timing.
  const timed = String(effectOf(animation)?.getTiming().easing ?? 'linear');
  const easing = timed === 'linear' ? String(frames[0]?.['easing'] ?? timed) : timed;
  const properties = keys.map((key) => (morph && key === 'transform' ? 'position' : dashed(key)));
  return { properties, change: changeOf(frames, keys), easing };
}
