/* The names Inspect gives values: of the tokens that give one, the one the style writes for it. */
import { resolved } from './checks/tokens.js';
import { namedIn, writtenTokens, type Ask } from './named-here.js';
import type { LoadPayload } from './protocol.js';

/** Which token names say what a property is, and the property the token is tried as. */
const KINDS = {
  colour: [/^colou?r/, 'color'],
  ink: [/^colou?r/, 'color'],
  family: [/font/, 'font-family'],
  size: [/font|text|size/, 'font-size'],
  weight: [/weight|font/, 'font-weight'],
  line: [/line|leading/, 'line-height'],
  space: [/spac|pad|gap/, 'padding-top'],
  radius: [/radius|round/, 'border-top-left-radius'],
  border: [/border/, 'border-top-width'],
  shadow: [/shadow|elevation/, 'box-shadow'],
} as const;
export type Kind = keyof typeof KINDS;

/** The token written for a value, and whether the design has tokens of its kind but none gives it. */
export type Named = (
  kind: Kind,
  value: string,
  at: { el: Element; property: string } | { said: string },
) => { token: string | null; loose: boolean };

/** Tokens as the browser computes them, through an element that takes each as a style. A value is
    called by a token only where the style writes that one. */
export function namer(
  { tokens, skin }: LoadPayload,
  probe: HTMLElement,
  written: (el: Element, property: string, value: string, names: string[]) => string | undefined,
): Named {
  const all = resolved({ ...tokens.all, ...tokens.skins[skin] }).map(
    ([name, value]) => [name.replaceAll('.', '-'), value] as const,
  );
  const known = new Map<Kind, { of: Map<string, string[]>; some: Set<string> }>();
  const computed = (kind: Kind) => {
    const [names, property] = KINDS[kind];
    const of = new Map<string, string[]>();
    // What the tokens named for the kind give.
    const some = new Set<string>();
    for (const [name, value] of all) {
      if (!CSS.supports(property, value)) continue;
      probe.style.cssText = 'border-style: solid';
      probe.style.setProperty(property, value);
      const said = getComputedStyle(probe).getPropertyValue(property);
      of.set(said, [...(of.get(said) ?? []), name]);
      if (names.test(name.replaceAll('-', '.'))) some.add(said);
    }
    return { of, some };
  };
  return (kind, value, at) => {
    const found = known.get(kind) ?? computed(kind);
    known.set(kind, found);
    const give = found.of.get(value) ?? [];
    const token =
      'el' in at ? written(at.el, at.property, value, give) : namedIn(at.said).find((name) => give.includes(name));
    return { token: token ?? null, loose: token === undefined && found.some.size > 0 && !found.some.has(value) };
  };
}

/** Reads the rows twice: first to learn what is to be asked of the page, which is then asked once,
    and again with the answers. */
export function namedRows<T>(payload: LoadPayload, probe: HTMLElement, rows: (named: Named) => T): T {
  const asks: Ask[] = [];
  rows(
    namer(payload, probe, (el, property, value, names) => {
      if (names.length > 0) asks.push({ el, property, value, names });
      return undefined;
    }),
  );
  const written = writtenTokens(payload, asks);
  const answers = new Map(asks.map(({ property }, i) => [property, written[i]]));
  return rows(namer(payload, probe, (_el, property) => answers.get(property)));
}
