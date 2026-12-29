/* The styles a drawing uses, as the browser computes them for the elements a reader sees: each
   value once, with how many elements have it and the token that gives it. */
import { pageRules } from '../inspect.js';
import { writer, type Writer } from '../named-here.js';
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

/** The token that gives the value, as far as this element says. A percentage is measured against its
    box, so no token gives it. A value some token gives is named only where the style writes that
    token; `unwritten` where this element's does not. */
function tokenOf(tokens: StyleTokens, { kind, value, properties }: Had, el: Element, written: Writer) {
  const given = tokens[kind];
  if (!given || value.endsWith('%') || value === 'normal') return { token: null };
  const names = given.get(value);
  if (!names) return { token: '' };
  const dashedNames = names.map((n) => n.replaceAll('.', '-'));
  for (const property of properties) {
    const name = written(el, property, dashedNames);
    if (name !== undefined) return { token: names[dashedNames.indexOf(name)] as string };
  }
  return { token: null, unwritten: true };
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

/** The values seen so far, each with its elements counted and the name the first that says one gives
    it. */
function tally(tokens: StyleTokens, payload: LoadPayload) {
  const values = new Map<string, StyleUse>();
  const asked = new Map<string, number>();
  const written = writer(payload, pageRules());

  const again = (seen: StyleUse, key: string, had: Had, el: Element) => {
    seen.count += 1;
    const times = asked.get(key) ?? 1;
    if (!seen.unwritten || times >= ASKED) return;
    asked.set(key, times + 1);
    const { token } = tokenOf(tokens, had, el, written);
    if (token !== null) Object.assign(seen, { token, unwritten: undefined });
  };

  const add = (had: Had, el: Element) => {
    const { kind, value } = had;
    const key = `${kind} ${value}`;
    const seen = values.get(key);
    if (seen) return again(seen, key, had, el);
    const found = tokenOf(tokens, had, el, written);
    const unnamedFont = kind === 'family' && found.token === '';
    const anchor = unnamedFont ? (anchorOf(el, payload.screenPath) ?? undefined) : undefined;
    values.set(key, { kind, value: safe(value), ...found, count: 1, ...(anchor ? { anchor } : {}) });
  };
  return { add, all: () => [...values.values()].slice(0, STYLE_VALUES_MAX) };
}

export function readStyles(tokens: StyleTokens, payload: LoadPayload, colourOnly: boolean): StyleReading {
  const elements = shownElements();
  const found = tally(tokens, payload);
  for (const el of elements) for (const had of valuesOf(el, colourOnly)) found.add(had, el);
  return {
    elements: elements.length,
    values: found.all(),
    idle: colourOnly ? [] : idleOffsets(elements, payload.screenPath),
  };
}
