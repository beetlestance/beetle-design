/* The usual reasons a layout does not hold long content, each as the style that shows it and the
   CSS that may mend it. A candidate is only a guess until it is tried (trial.ts). */
import type { Rule } from '../protocol.js';
import { textNodes } from '../checks/visible.js';
import { declared } from './declared.js';

export type Declaration = [property: string, value: string];

export interface Candidate {
  element: Element;
  declarations: Declaration[];
  cause: string;
  /** The style itself shows this is the reason, whether or not the CSS mends it. */
  sure: boolean;
}

interface Place {
  el: Element;
  rules: CSSStyleRule[];
  style: CSSStyleDeclaration;
  /** How its parent lays it out. */
  held: 'row' | 'column' | 'grid' | 'other';
}

function placeOf(el: Element, rules: CSSStyleRule[]): Place {
  const parent = el.parentElement ? getComputedStyle(el.parentElement) : undefined;
  const flex = parent && /flex/.test(parent.display) ? parent.flexDirection : undefined;
  const held = flex
    ? flex.startsWith('row')
      ? 'row'
      : 'column'
    : /grid/.test(parent?.display ?? '')
      ? 'grid'
      : 'other';
  return { el, rules, style: getComputedStyle(el), held };
}

type Detector = (place: Place) => Candidate[];

const guess = (element: Element, cause: string, sets: Declaration[][], sure = false): Candidate[] =>
  sets.map((declarations) => ({ element, declarations, cause, sure }));

const hasText = (el: Element) => (el.textContent ?? '').trim() !== '';
/** A part with no space to break at, long enough to be wider than a column. */
const longPart = (el: Element) => /\S{15,}/.test(el.textContent ?? '');
const ANYWHERE: Declaration = ['overflow-wrap', 'anywhere'];
const SHRINKS: Declaration = ['min-width', '0'];
const LENGTH = /^-?[\d.]+(px|rem|em|ch)$/;

const minimum: Detector = ({ el, style, held }) => {
  if ((held !== 'row' && held !== 'grid') || !/^(auto|0px)$/.test(style.minWidth) || !hasText(el)) return [];
  const where = held === 'row' ? 'in a flex row' : 'in a grid';
  const cause = `It is ${where} and cannot be narrower than its longest word, so long content pushes it wider.`;
  const own: Declaration[][] = style.minWidth === 'auto' ? [[SHRINKS]] : [];
  return guess(el, cause, [...own, [SHRINKS, ANYWHERE]]);
};

const column: Detector = ({ el, rules, style }) => {
  if (!/grid/.test(style.display)) return [];
  const columns = declared(rules, el, 'grid-template-columns')?.value ?? '';
  const fixed = columns.replace(/(?<!minmax\([^()]*)\b(\d*\.?\d+fr)\b/g, 'minmax(0, $1)');
  if (fixed === columns) return [];
  return guess(el, 'A grid column in fr cannot be narrower than its content.', [[['grid-template-columns', fixed]]]);
};

const unbroken: Detector = ({ el, style }) => {
  if (textNodes(el).length === 0 || !longPart(el) || style.overflowWrap === 'anywhere') return [];
  return guess(el, 'The text has a long part with no space to break at.', [[ANYWHERE]]);
};

const oneLine: Detector = ({ el, style, held }) => {
  if (!/nowrap|^pre$/.test(style.whiteSpace) || !hasText(el)) return [];
  const normal: Declaration = ['white-space', 'normal'];
  const sets = [[normal], [normal, ANYWHERE]];
  if (held === 'row') sets.push([normal, ANYWHERE, SHRINKS]);
  const sure = textNodes(el).length > 0 && style.textOverflow !== 'ellipsis' && style.overflowX === 'visible';
  return guess(el, 'It is set to stay on one line (white-space: nowrap).', sets, sure);
};

const width: Detector = ({ el, rules }) => {
  const set = declared(rules, el, 'width')?.value;
  if (!set || !LENGTH.test(set) || parseFloat(set) < 24) return [];
  return guess(el, `Its width is fixed at ${set}.`, [
    [['max-width', '100%']],
    [
      ['width', 'auto'],
      ['min-width', set],
    ],
    [
      ['width', 'auto'],
      ['max-width', '100%'],
    ],
  ]);
};

const height: Detector = ({ el, rules }) => {
  const set = declared(rules, el, 'height')?.value;
  // What scrolls is that high on purpose.
  if (!set || !LENGTH.test(set) || !hasText(el) || /auto|scroll/.test(getComputedStyle(el).overflowY)) return [];
  const sets: Declaration[][] = [
    [
      ['height', 'auto'],
      ['min-height', set],
    ],
  ];
  return guess(el, `Its height is fixed at ${set}, so longer or larger text does not fit.`, sets);
};

const row: Detector = ({ el, style }) => {
  if (!/flex/.test(style.display) || !style.flexDirection.startsWith('row') || style.flexWrap !== 'nowrap') return [];
  if (el.children.length < 2) return [];
  return guess(el, 'The row does not wrap, so what does not fit is pushed out.', [[['flex-wrap', 'wrap']]]);
};

const gap: Detector = ({ el, style }) => {
  if (!/flex|grid/.test(style.display) || parseFloat(style.columnGap) > 0 || el.children.length < 2) return [];
  return guess(el, 'Nothing keeps a space between its parts.', [[['column-gap', '8px']]]);
};

const shrunk: Detector = ({ el, style, held }) => {
  const squeezed =
    held === 'row' && style.flexShrink !== '0'
      ? guess(el, 'It may shrink in its flex row, so what is beside it squeezes it.', [[['flex-shrink', '0']]], true)
      : [];
  const stretched =
    held === 'row' || held === 'grid'
      ? guess(el, 'The row stretches it to its own height.', [[['align-self', 'flex-start']]])
      : [];
  return [...squeezed, ...stretched];
};

const badge: Detector = ({ el, style, held }) => {
  if (/nowrap/.test(style.whiteSpace)) return [];
  const nowrap: Declaration = ['white-space', 'nowrap'];
  const sets: Declaration[][] = [[nowrap]];
  if (held === 'row') sets.push([nowrap, ['flex-shrink', '0']]);
  return guess(el, 'It is allowed to wrap onto a second line.', sets, true);
};

const tight: Detector = ({ el, style }) => {
  const share = parseFloat(style.lineHeight) / parseFloat(style.fontSize);
  if (!(share < 1.35)) return [];
  const cause = `A line height of ${Math.round(share * 100) / 100} leaves no room for tall letters and tails where overflow is hidden.`;
  return guess(el, cause, [[['line-height', '1.35']], [['line-height', '1.6']]], true);
};

const shortened: Detector = ({ el, style, held }) => {
  const clamped = !/^(none|)$/.test(style.webkitLineClamp);
  const cause = `It is cut ${clamped ? 'after some lines' : 'with an ellipsis'}, and nothing holds the whole text.`;
  const wrap: Declaration[] = clamped ? [['-webkit-line-clamp', 'none']] : [['white-space', 'normal']];
  const sets = [wrap, [...wrap, ANYWHERE]];
  if (held === 'row') sets.push([...wrap, ANYWHERE, SHRINKS]);
  return guess(el, cause, sets, true);
};

/** What may make something too wide or too tall, for the problems of room. */
const ROOM = [minimum, column, unbroken, oneLine, width, height, row];

interface Plan {
  /** Tried on the element itself. */
  own: Detector[];
  /** Tried on what is around it, which may be what takes its room. */
  around: Detector[];
}

export const PLANS: Partial<Record<Rule, Plan>> = {
  'page-scrolls-sideways': { own: ROOM, around: ROOM },
  'scrolls-both-ways': { own: ROOM, around: ROOM },
  'out-of-reach': { own: [shrunk, ...ROOM], around: ROOM },
  'text-cut-off': { own: ROOM, around: ROOM },
  'text-spills-out': { own: ROOM, around: ROOM },
  'lies-over-another': { own: ROOM, around: ROOM },
  'touches-neighbour': { own: ROOM, around: [...ROOM, gap] },
  squashed: { own: [shrunk], around: [minimum, unbroken, oneLine] },
  'badge-wraps': { own: [badge, width, height], around: [minimum, unbroken] },
  'word-broken': { own: [badge, shrunk, width], around: [] },
  'letters-cut': { own: [tight, height], around: [tight, height] },
  'cut-no-way-to-read': { own: [shortened], around: [] },
};

export const candidatesOn = (el: Element, detectors: Detector[], rules: CSSStyleRule[]): Candidate[] => {
  const place = placeOf(el, rules);
  return detectors.flatMap((detect) => detect(place));
};
