/* The styles a drawing uses, as the browser computes them for the elements a reader sees: each
   value once, with how many elements have it and the token that gives it. */
import { pageRules } from '../inspect.js';
import { namedOn, namedUp } from '../named-here.js';
import { STYLE_VALUES_MAX, type StyleKind, type StyleReading, type StyleUse } from '../styles-protocol.js';
import { colourOf } from './colour.js';
import { idleOffsets } from './idle.js';
import { styleOf } from './measures.js';
import { anchorOf, shownElements } from './problem.js';
import type { StyleTokens } from './styleTokens.js';

const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'] as const;
const FIELDS = 'input:not([type=checkbox], [type=radio], [type=range]), textarea, select';

/** It shows letters of its own, so how they are set can be seen. */
const writes = (el: Element) =>
  el.matches(FIELDS) || [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());

type Seen = [StyleKind, string | null];

/** As the viewer takes it: one value it refused would lose the whole answer. */
const safe = (value: string) => value.replace(/[;{}<>]/g, '').slice(0, 300);

function typeOf(el: Element, style: CSSStyleDeclaration): Seen[] {
  if (!writes(el)) return [];
  return [
    ['text', colourOf(style.color)],
    ['size', style.fontSize],
    ['family', style.fontFamily],
    ['weight', style.fontWeight],
    ['line', style.lineHeight],
  ];
}

function boxOf(style: CSSStyleDeclaration): Seen[] {
  const borders = SIDES.filter(
    (side) => style[`border${side}Width`] !== '0px' && style[`border${side}Style`] !== 'none',
  );
  // A gap does something only between the items of a flex, a grid or columns.
  const gapped = /flex|grid/.test(style.display) || style.columnCount !== 'auto';
  const spaces = [
    style.paddingTop,
    style.paddingRight,
    style.paddingBottom,
    style.paddingLeft,
    ...(gapped ? [style.rowGap, style.columnGap] : []),
  ];
  return [
    ['background', colourOf(style.backgroundColor)],
    ...borders.map((side): Seen => ['border', colourOf(style[`border${side}Color`])]),
    ...spaces.map((value): Seen => ['space', value === '0px' || value === 'normal' ? null : value]),
    ...CORNERS.map((corner): Seen => {
      const value = style[`border${corner}Radius`];
      return ['radius', value === '0px' ? null : value];
    }),
    ['shadow', style.boxShadow === 'none' ? null : style.boxShadow],
  ];
}

/** Kinds an element takes from the ones around it. */
const HANDED_DOWN: readonly StyleKind[] = ['text', 'size', 'family', 'weight', 'line'];

/** The token that gives the value: of several, the one the style names on the element. A percentage
    is measured against its box, so no token gives it. */
function tokenOf(tokens: StyleTokens, [kind, value]: [StyleKind, string], el: Element, rules: CSSStyleRule[]) {
  const given = tokens[kind];
  if (!given || value.endsWith('%') || value === 'normal') return null;
  const names = given.get(value) ?? [];
  if (names.length < 2) return names[0] ?? '';
  const written = (HANDED_DOWN.includes(kind) ? namedUp : namedOn)(el, rules);
  return [...written].map((w) => names.find((n) => n.replaceAll('.', '-') === w)).find(Boolean) ?? (names[0] as string);
}

/** What a theme changes. The drawing that asks colours alone is read for these: the rest is read
    once, in the first theme. */
const THEMED: readonly StyleKind[] = ['text', 'background', 'border', 'shadow'];

/** Each value the element has, once. */
function valuesOf(el: Element, colourOnly: boolean): [StyleKind, string][] {
  const style = styleOf(el);
  const own = new Map<string, [StyleKind, string]>();
  for (const [kind, value] of [...typeOf(el, style), ...boxOf(style)])
    if (value !== null && (!colourOnly || THEMED.includes(kind))) own.set(`${kind} ${value}`, [kind, value]);
  return [...own.values()];
}

export function readStyles(tokens: StyleTokens, screenPath: string, colourOnly: boolean): StyleReading {
  const elements = shownElements();
  const values = new Map<string, StyleUse>();
  const rules = pageRules();
  for (const el of elements)
    for (const [kind, value] of valuesOf(el, colourOnly)) {
      const key = `${kind} ${value}`;
      const seen = values.get(key);
      if (seen) {
        seen.count += 1;
        continue;
      }
      const token = tokenOf(tokens, [kind, value], el, rules);
      const anchor = kind === 'family' && token === '' ? (anchorOf(el, screenPath) ?? undefined) : undefined;
      values.set(key, { kind, value: safe(value), token, count: 1, ...(anchor ? { anchor } : {}) });
    }
  return {
    elements: elements.length,
    values: [...values.values()].slice(0, STYLE_VALUES_MAX),
    idle: colourOnly ? [] : idleOffsets(elements, screenPath),
  };
}
