/* Which values the design's tokens give, by kind, each as the browser computes it. A kind the
   design has no token of is not judged. */
import type { LoadPayload } from '../protocol.js';
import type { StyleKind } from '../styles-protocol.js';
import { colourOf } from './colour.js';
import { resolved } from './tokens.js';

/** Computed value → the tokens that give it, the first one first; undefined for a kind not judged. */
export type StyleTokens = Partial<Record<StyleKind, Map<string, string[]>>>;

interface Reader {
  kind: StyleKind;
  /** The CSS property a token of this kind is a value of. */
  property: string;
  /** Which token names are of this kind; lengths without a name of their own count for all. */
  named: RegExp;
}

const LENGTHS: Reader[] = [
  { kind: 'size', property: 'font-size', named: /font|text|type/ },
  { kind: 'radius', property: 'border-top-left-radius', named: /radius|round|corner/ },
  { kind: 'space', property: 'padding-top', named: /space|spacing|gap|pad/ },
];

const OTHERS: Reader[] = [
  { kind: 'weight', property: 'font-weight', named: /weight/ },
  { kind: 'family', property: 'font-family', named: /font|family/ },
  { kind: 'shadow', property: 'box-shadow', named: /shadow|elevation/ },
];

/** A length, a number or an easing is no family, whatever the token is called. A name may start
    with a dash, as `-apple-system` does. */
const isFamily = (value: string) => !/^[+-]?\.?\d|\(/.test(value.trim());

function computedAs(probe: HTMLElement, property: string, value: string): string | undefined {
  if (!CSS.supports(property, value)) return undefined;
  probe.style.cssText = '';
  probe.style.setProperty(property, value);
  return getComputedStyle(probe).getPropertyValue(property);
}

const put = (out: StyleTokens, kind: StyleKind, value: string, token: string) => {
  const found = (out[kind] ??= new Map());
  found.set(value, [...(found.get(value) ?? []), token]);
};

function addOther(out: StyleTokens, probe: HTMLElement, name: string, value: string) {
  for (const { kind, property, named } of OTHERS) {
    if (!named.test(name) || (kind === 'family' && !isFamily(value))) continue;
    const computed = computedAs(probe, property, value);
    if (computed !== undefined) return put(out, kind, computed, name);
  }
}

/** A token named for one kind of length gives that kind; a length of another name gives any. */
function addLength(out: StyleTokens, probe: HTMLElement, name: string, value: string) {
  const named = LENGTHS.filter((reader) => reader.named.test(name));
  for (const { kind, property } of named.length ? named : LENGTHS) {
    const computed = computedAs(probe, property, value);
    if (computed !== undefined) put(out, kind, computed, name);
  }
}

/** A version's tokens are the same object from one drawing to the next, and a probe per token is
    not nothing. */
const made = new WeakMap<LoadPayload['tokens'], Map<string, StyleTokens>>();

/** It may put an element on the page for a moment, so it is called before anything is measured. */
export function styleTokens({ tokens, skin }: LoadPayload): StyleTokens {
  let of = made.get(tokens);
  if (!of) made.set(tokens, (of = new Map()));
  let found = of.get(skin);
  if (!found) of.set(skin, (found = probed(tokens, skin)));
  return found;
}

function probed(tokens: LoadPayload['tokens'], skin: string): StyleTokens {
  const colours = new Map<string, string[]>();
  const out: StyleTokens = { text: colours, background: colours, border: colours };
  const probe = document.createElement('span');
  document.body.append(probe);
  for (const [name, value] of resolved({ ...tokens.all, ...tokens.skins[skin] })) {
    if (value.includes('var(')) continue;
    const colour = computedAs(probe, 'color', value);
    if (colour !== undefined) {
      const hex = colourOf(colour);
      if (hex) colours.set(hex, [...(colours.get(hex) ?? []), name]);
    } else if (computedAs(probe, 'padding-top', value) !== undefined) addLength(out, probe, name, value);
    else addOther(out, probe, name, value);
  }
  probe.remove();
  return out;
}
