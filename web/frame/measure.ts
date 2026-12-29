/* How each element is drawn: its place, size, the styles a reader sees and the words shown in it,
   for Compare to set beside the same element in another version. */
import { once } from './checks/measures.js';
import { isShown } from './checks/problem.js';
import { wordsShown } from './words-shown.js';
import { anchorFor } from './address.js';
import { hashOf } from './hash.js';
import { paintOf } from './paint.js';
import { anchorKey, MEASURED_MAX, type Measured } from './protocol.js';

const hex = (n: string) => Math.round(Number(n)).toString(16).padStart(2, '0');

/** `#rrggbb` as in tokens, with the opacity when it is not whole; undefined when nothing is painted. */
export function colour(value: string): string | undefined {
  const [r, g, b, a = '1'] = value.match(/[\d.]+/g) ?? [];
  if (!value.startsWith('rgb') || r === undefined || g === undefined || b === undefined) return value;
  if (Number(a) === 0) return undefined;
  return `#${hex(r)}${hex(g)}${hex(b)}${a === '1' ? '' : ` at ${Math.round(Number(a) * 100)} %`}`;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const unlessNone = (value: string) => (value === 'none' ? undefined : value);

/** One value when the four sides agree. */
const joined = (values: (string | undefined)[]) =>
  new Set(values).size === 1 ? values[0] : values.map((v) => v ?? 'none').join(', ');

function stylesOf(style: CSSStyleDeclaration): Record<string, string> {
  const side = (name: string) => style.getPropertyValue(name);
  const border = SIDES.map((s) =>
    side(`border-${s}-style`) === 'none' || side(`border-${s}-width`) === '0px'
      ? undefined
      : [side(`border-${s}-width`), colour(side(`border-${s}-color`))].join(' '),
  );
  const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((c) => side(`border-${c}-radius`));
  const all: Record<string, string | undefined> = {
    'text colour': colour(style.color),
    background: colour(style.backgroundColor),
    border: joined(border),
    radius: joined(corners),
    'font size': style.fontSize,
    'font weight': style.fontWeight,
    shadow: unlessNone(style.boxShadow),
    opacity: style.opacity === '1' ? undefined : style.opacity,
  };
  return Object.fromEntries(Object.entries(all).flatMap(([k, v]) => (v === undefined ? [] : [[k, v.slice(0, 200)]])));
}

/** Endless animations are measured where they begin, so two pages are held at the same moment. */
function rewind() {
  for (const animation of document.getAnimations())
    if (animation.effect?.getComputedTiming().endTime === Infinity) animation.currentTime = 0;
}

/** The words shown count as one more thing a reader sees, held as a fingerprint of them. */
function addWords(at: ReadonlyMap<Element, number>, out: Measured[]) {
  for (const [el, words] of once(() => wordsShown(at))) {
    const measured = out[at.get(el) ?? -1];
    if (measured) measured.styles.words = hashOf(words);
  }
}

/** Every element with an id that is drawn, in the page's order; `parent` is its nearest such
    ancestor's place in the list. */
export function measure(screenPath: string): Measured[] {
  rewind();
  const at = new Map<Element, number>();
  const copies = new Map<string, number>();
  const out: Measured[] = [];
  for (const el of document.body.querySelectorAll('[data-id]')) {
    const { file, id } = anchorFor(el, screenPath);
    const key = anchorKey({ file, id });
    const copy = copies.get(key) ?? 0;
    copies.set(key, copy + 1);
    // A hidden copy keeps its number, so the ones after it are still held beside their own.
    if (!isShown(el)) continue;
    if (out.length === MEASURED_MAX) break;
    const r = el.getBoundingClientRect();
    const holder = el.parentElement?.closest('[data-id]');
    at.set(el, out.length);
    const style = getComputedStyle(el);
    out.push({
      ...{ file, id, copy, parent: (holder && at.get(holder)) ?? null },
      rect: { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height },
      styles: stylesOf(style),
      ...paintOf(el, style),
    });
  }
  addWords(at, out);
  return out;
}
