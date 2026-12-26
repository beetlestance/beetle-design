/* How a value and its counts are said. */
import type { StyleKind } from '../../../../frame/styles-protocol.js';
import { counted } from '../../checks/problems.js';
import type { Value } from './inUse.js';

export const COLOUR_USES: { kind: StyleKind; title: string }[] = [
  { kind: 'text', title: 'Text' },
  { kind: 'background', title: 'Background' },
  { kind: 'border', title: 'Border' },
];

const KIND_WORDS: Record<StyleKind, string> = {
  text: 'Text colour',
  background: 'Background colour',
  border: 'Border colour',
  size: 'Font size',
  family: 'Font family',
  weight: 'Font weight',
  line: 'Line height',
  space: 'Spacing',
  radius: 'Radius',
  shadow: 'Shadow',
};

const isColour = (kind: StyleKind) => kind === 'text' || kind === 'background' || kind === 'border';

/** A token as a style sheet names it, without the two dashes. */
const tokenName = (token: string) => token.replaceAll('.', '-');

const firstFont = (stack: string) => (stack.split(',')[0] ?? stack).replace(/["']/g, '').trim();

/** The name under a value's picture: a colour by its token, a font by its first name, a shadow by
    the end of its token's name. */
export function nameOf({ kind, value, token }: Value): string {
  if (isColour(kind)) return token ? tokenName(token) : value.toUpperCase();
  if (kind === 'family') return firstFont(value);
  if (kind === 'shadow') return token ? (token.split('.').at(-1) as string) : 'shadow';
  return value;
}

export const uses = (n: number) => counted(n, 'use');

/** "Text colour, not a token · 214 uses in 57 states". */
export function sumOf({ kind, value, token, count, states }: Value): string {
  const named = token ? `, ${tokenName(token)}` : token === '' ? ', not a token' : '';
  const written = isColour(kind) && token ? ` · ${value.toUpperCase()}` : '';
  return `${KIND_WORDS[kind]}${named}${written} · ${uses(count)} in ${counted(states.length, 'state')}`;
}
