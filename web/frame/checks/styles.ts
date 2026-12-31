/* The styles a drawing uses, as the browser computes them for the elements a reader sees: each
   value once, with how many elements have it and the token that gives it. */
import { writtenTokens, type Ask } from '../named-here.js';
import { STYLE_VALUES_MAX, type StyleKind, type StyleReading, type StyleUse } from '../styles-protocol.js';
import { colourOf } from './colour.js';
import { idleOffsets } from './idle.js';
import { styleOf } from './measures.js';
import { anchorOf, shownElements } from './problem.js';
import type { StyleTokens } from './styleTokens.js';
import type { LoadPayload } from '../protocol.js';

const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'] as const;
const FIELDS = 'input:not([type=checkbox], [type=radio], [type=range]), textarea, select';

/** It shows letters of its own, so how they are set can be seen. */
const writes = (el: Element) =>
  el.matches(FIELDS) || [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());

/** A kind, the value and the longhand property that has it. */
type Seen = [kind: StyleKind, value: string | null, property: string];

/** As the viewer takes it: one value it refused would lose the whole answer. */
const safe = (value: string) => value.replace(/[;{}<>]/g, '').slice(0, 300);

function typeOf(el: Element, style: CSSStyleDeclaration): Seen[] {
  if (!writes(el)) return [];
  return [
    ['text', colourOf(style.color), 'color'],
    ['size', style.fontSize, 'font-size'],
    ['family', style.fontFamily, 'font-family'],
    ['weight', style.fontWeight, 'font-weight'],
    ['line', style.lineHeight, 'line-height'],
  ];
}

function boxOf(style: CSSStyleDeclaration): Seen[] {
  const borders = SIDES.filter(
    (side) => style[`border${side}Width`] !== '0px' && style[`border${side}Style`] !== 'none',
  );
  // A gap does something only between the items of a flex, a grid or columns.
  const gapped = /flex|grid/.test(style.display) || style.columnCount !== 'auto';
  const spaces: [string, string][] = [
    ...SIDES.map((side): [string, string] => [`padding-${side.toLowerCase()}`, style[`padding${side}`]]),
    ...(gapped
      ? ([
          ['row-gap', style.rowGap],
          ['column-gap', style.columnGap],
        ] as [string, string][])
      : []),
  ];
  return [
    ['background', colourOf(style.backgroundColor), 'background-color'],
    ...borders.map((side): Seen => [
      'border',
      colourOf(style[`border${side}Color`]),
      `border-${side.toLowerCase()}-color`,
    ]),
    ...spaces.map(([property, value]): Seen => [
      'space',
      value === '0px' || value === 'normal' ? null : value,
      property,
    ]),
    ...CORNERS.map((corner): Seen => {
      const value = style[`border${corner}Radius`];
      const property = `border-${corner.replace(/(?!^)(?=[A-Z])/, '-').toLowerCase()}-radius`;
      return ['radius', value === '0px' ? null : value, property];
    }),
    ['shadow', style.boxShadow === 'none' ? null : style.boxShadow, 'box-shadow'],
  ];
}

/** The token that gives the value, as far as the tokens say: '' when none does, null when this is
    not judged, and `unwritten` until a style is found to write one of `names`. A percentage is
    measured against its box, so no token gives it. */
function tokenOf(
  tokens: StyleTokens,
  { kind, value }: Had,
): Pick<StyleUse, 'token' | 'unwritten'> & { names: string[] } {
  const given = tokens[kind];
  if (!given || value.endsWith('%') || value === 'normal') return { token: null, names: [] };
  const names = given.get(value);
  return names ? { token: null, unwritten: true, names } : { token: '', names: [] };
}

/** What a theme changes. The drawing that asks colours alone is read for these: the rest is read
    once, in the first theme. */
const THEMED: readonly StyleKind[] = ['text', 'background', 'border', 'shadow'];

interface Had {
  kind: StyleKind;
  value: string;
  /** The properties of the element that have it. */
  properties: string[];
}

/** Each value the element has, once. */
function valuesOf(el: Element, colourOnly: boolean): Had[] {
  const style = styleOf(el);
  const own = new Map<string, Had>();
  for (const [kind, value, property] of [...typeOf(el, style), ...boxOf(style)]) {
    if (value === null || (colourOnly && !THEMED.includes(kind))) continue;
    const had = own.get(`${kind} ${value}`);
    if (had) had.properties.push(property);
    else own.set(`${kind} ${value}`, { kind, value, properties: [property] });
  }
  return [...own.values()];
}

/** Elements asked for the name of one value before it is given up as unwritten. */
const ASKED = 8;

/** A value some token gives, and what is asked of the first elements that have it. */
interface Named {
  seen: StyleUse;
  names: string[];
  asks: Ask[];
  elements: number;
}

/** The values seen so far, each with its elements counted and what is to be asked for its name. */
function tally(tokens: StyleTokens, screenPath: string) {
  const values = new Map<string, StyleUse>();
  const named = new Map<string, Named>();

  const ask = (of: Named | undefined, { properties, value }: Had, el: Element) => {
    if (!of || of.elements >= ASKED) return;
    of.elements += 1;
    const names = of.names.map((n) => n.replaceAll('.', '-'));
    for (const property of properties) of.asks.push({ el, property, value, names });
  };

  const add = (had: Had, el: Element) => {
    const { kind, value } = had;
    const key = `${kind} ${value}`;
    let seen = values.get(key);
    if (seen) seen.count += 1;
    else {
      const { names, ...found } = tokenOf(tokens, had);
      const unnamedFont = kind === 'family' && found.token === '';
      const anchor = unnamedFont ? (anchorOf(el, screenPath) ?? undefined) : undefined;
      seen = { kind, value: safe(value), ...found, count: 1, ...(anchor ? { anchor } : {}) };
      values.set(key, seen);
      if (names.length > 0) named.set(key, { seen, names, asks: [], elements: 0 });
    }
    // The computed value, as the element has it: a colour is kept in another form.
    ask(named.get(key), had, el);
  };
  return { add, named: () => [...named.values()], all: () => [...values.values()].slice(0, STYLE_VALUES_MAX) };
}

/** Names each value by the token the first of its elements that writes one writes, asking the page
    once for them all. */
function name(payload: LoadPayload, named: readonly Named[]) {
  const all = named.flatMap((of) => of.asks.map((ask) => ({ of, ask })));
  const written = writtenTokens(
    payload,
    all.map((a) => a.ask),
  );
  all.forEach(({ of }, i) => {
    const found = written[i];
    if (found === undefined || !of.seen.unwritten) return;
    of.seen.token = of.names.find((n) => n.replaceAll('.', '-') === found) as string;
    delete of.seen.unwritten;
  });
}

/** `name` adds to the reading the tokens its styles write. It changes the page for a moment and puts
    it back, so it is called once all else is read, and the page is restyled once less. */
export function readStyles(
  tokens: StyleTokens,
  payload: LoadPayload,
  colourOnly: boolean,
): { reading: StyleReading; name: () => void } {
  const elements = shownElements();
  const found = tally(tokens, payload.screenPath);
  for (const el of elements) for (const had of valuesOf(el, colourOnly)) found.add(had, el);
  const reading = {
    elements: elements.length,
    values: found.all(),
    idle: colourOnly ? [] : idleOffsets(elements, payload.screenPath),
  };
  const named = found.named();
  return { reading, name: () => name(payload, named) };
}
