/* Which token a style really writes for a property of an element. The browser answers: for a moment
   every token in question is given a value of its own on the root, and the one read back off the
   element is the one written there. So a value is never named after a token only because the two are
   equal. All that is asked of a page is asked in one go: the styles are worked out twice with the
   tokens changed and once to put them back, however much is asked. */
import { resolved } from './checks/tokens.js';
import type { LoadPayload } from './protocol.js';

const USED = /var\(\s*--([\w-]+)/g;

/** The variables a text of CSS reads, without their dashes. */
export const namedIn = (css: string): string[] => Array.from(css.matchAll(USED), ([, name]) => name as string);

export interface Ask {
  el: Element;
  /** A longhand property and what it computes to on the element. */
  property: string;
  value: string;
  /** The tokens that give that value, with dashes for dots. */
  names: readonly string[];
}

const STILL = '*, *::before, *::after { transition: none !important; overflow-anchor: none !important }';

/** What a font size and a colour are counted from by others: asked first, then held. */
const HELD = ['font-size', 'color'];

/** A value of its own for one token, the `at`th, near the one it has where that changes the layout,
    so that no rule that asks about sizes switches while the tokens are changed. */
function ownValue({ property, value }: Ask, at: number, written: string): string {
  if (property.endsWith('color')) return `rgb(1, ${2 + Math.floor(at / 250)}, ${at % 250})`;
  if (property === 'font-family') return `bd-probe-${at}`;
  // A weight is counted in quarters at the finest, from 1 to 1000.
  if (property === 'font-weight') return String(((Number.parseFloat(value) + at) % 1000) + 1);
  if (property === 'box-shadow') return `0px 0px 0px ${at + 1}px rgb(1, 2, 3)`;
  if (property === 'line-height' && /^\s*[\d.]+\s*$/.test(written)) return String(Number(written) + (at + 1) / 1024);
  // A border's width is drawn in whole pixels.
  const step = property.endsWith('width') ? 1 : 1 / 32;
  return `${(Number.parseFloat(value) || 0) + (at + 1) * step}px`;
}

/** Each token asked about with its own value. */
function ownValues({ tokens, skin }: LoadPayload, asks: readonly Ask[]): Map<string, string> {
  const written = new Map(
    resolved({ ...tokens.all, ...tokens.skins[skin] }).map(([name, value]) => [name.replaceAll('.', '-'), value]),
  );
  const own = new Map<string, string>();
  // Widths first: a token they ask about needs a whole pixel of its own.
  const widths = asks.filter((ask) => ask.property.endsWith('width'));
  for (const ask of [...widths, ...asks])
    for (const name of ask.names) if (!own.has(name)) own.set(name, ownValue(ask, own.size, written.get(name) ?? ''));
  return own;
}

/** What each ask would read, by token, worked out as the browser computes it before anything is
    changed. */
function expected(asks: readonly Ask[], own: ReadonlyMap<string, string>): Map<string, string>[] {
  const probe = document.createElement('span');
  document.body.append(probe);
  const known = new Map<string, string>();
  const computed = (property: string, value: string, size: string) => {
    const key = `${property} ${size} ${value}`;
    let found = known.get(key);
    if (found === undefined) {
      probe.style.cssText = 'transition: none !important; border-style: solid';
      if (size) probe.style.fontSize = size;
      probe.style.setProperty(property, value);
      known.set(key, (found = getComputedStyle(probe).getPropertyValue(property)));
    }
    return found;
  };
  const out = asks.map(({ el, property, names }) => {
    const size = property === 'line-height' ? getComputedStyle(el).fontSize : '';
    return new Map(names.map((name) => [computed(property, own.get(name) as string, size), name]));
  });
  probe.remove();
  return out;
}

/** Puts an element's `style` back as it was. One that had none is left with none: the browser writes
    the attribute only when it is read, and removing it unwritten would leave an empty one. */
function putBack(el: Element, was: string | null) {
  el.setAttribute('style', was ?? '');
  if (was === null) el.removeAttribute('style');
}

/** Holds each element's font size and colour as they are; answers what puts its style back. */
function hold(elements: ReadonlyMap<Element, readonly string[]>): () => void {
  const was: (readonly [Element, string | null])[] = [];
  for (const [el, values] of elements) {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue;
    was.push([el, el.getAttribute('style')]);
    HELD.forEach((property, i) => el.style.setProperty(property, values[i] as string, 'important'));
  }
  return () => {
    for (const [el, style] of was) putBack(el, style);
  };
}

/** What each element reads for each ask while the tokens have their own values. */
function readWith(asks: readonly Ask[], own: ReadonlyMap<string, string>): string[] {
  const root = document.documentElement;
  const still = document.createElement('style');
  still.textContent = STILL;
  const elements = new Map(
    asks.map(({ el }) => {
      const style = getComputedStyle(el);
      return [el, HELD.map((property) => style.getPropertyValue(property))] as const;
    }),
  );
  const style = root.getAttribute('style');
  const read = new Array<string>(asks.length);
  const readThose = (first: boolean) =>
    asks.forEach(({ el, property }, i) => {
      if (HELD.includes(property) === first) read[i] = getComputedStyle(el).getPropertyValue(property);
    });
  document.head.append(still);
  for (const [name, value] of own) root.style.setProperty(`--${name}`, value, 'important');
  readThose(true);
  const release = hold(elements);
  readThose(false);
  release();
  putBack(root, style);
  // Worked out again before transitions are let go, so that none starts.
  void getComputedStyle(root).color;
  still.remove();
  return read;
}

/** For each ask, the token written for the property on the element; undefined where none is. */
export function writtenTokens(payload: LoadPayload, asks: readonly Ask[]): (string | undefined)[] {
  if (asks.length === 0) return [];
  const own = ownValues(payload, asks);
  const wanted = expected(asks, own);
  return readWith(asks, own).map((value, i) => wanted[i]?.get(value));
}
