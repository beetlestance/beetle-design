/* What web standards and widely used tools advise against, by how a design's files are written: one
   finding for a rule and a file. Every rule names its public source; what has none is not a rule here.
   Each says only what the file proves; what depends on the drawing is the worker's to measure
   (web/frame/checks/built.ts). */
import { counted } from '../../checks/problems.js';
import { declarationsOf, isInKeyframes, isKeyframes, isStyle, listOf, type Rule } from './css.js';
import type { Node } from './markup.js';
import type { Reading, Source } from './reading.js';

export interface Place {
  line: number;
  /** The element written there. */
  node?: Node;
}

export interface RuleFinding {
  rule: string;
  path: string;
  title: string;
  fix: string;
  source: Advice;
  places: Place[];
}

/** Who advises it, and where. */
export interface Advice {
  name: string;
  href: string;
}

const LIGHTHOUSE = 'https://developer.chrome.com/docs/lighthouse/performance';
const ADVICE = {
  important: {
    name: 'Stylelint, declaration-no-important',
    href: 'https://stylelint.io/user-guide/rules/declaration-no-important/',
  },
  'duplicate-rule': {
    name: 'Stylelint, no-duplicate-selectors',
    href: 'https://stylelint.io/user-guide/rules/no-duplicate-selectors/',
  },
  'unmatched-rule': { name: 'Lighthouse, unused CSS', href: `${LIGHTHOUSE}/unused-css-rules` },
  'layout-motion': { name: 'web.dev, animations', href: 'https://web.dev/articles/animations-guide' },
  'pasted-picture': { name: 'web.dev, data URLs', href: 'https://web.dev/articles/optimize-lcp' },
  'unsized-picture': { name: 'web.dev, layout shift', href: 'https://web.dev/articles/optimize-cls' },
  'inline-style': {
    name: 'MDN, Content Security Policy',
    href: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src',
  },
} satisfies Record<string, Advice>;

type Check = (source: Source, reading: Reading) => Omit<RuleFinding, 'path'> | undefined;

/** A finding for the places there are; none without any. */
function found(rule: keyof typeof ADVICE, places: Place[], title: (n: number) => string, fix: string) {
  return places.length > 0 ? { rule, places, title: title(places.length), fix, source: ADVICE[rule] } : undefined;
}

const IMPORTANT = /!\s*important/i;
/** Turning motion off for a reader who asks has to win over everything. */
const calms = ({ selector, around }: Rule) => [...around, selector].some((s) => /prefers-reduced-motion/i.test(s));

const important: Check = ({ rules }) =>
  found(
    'important',
    rules
      .filter((r) => !calms(r))
      .flatMap((r) => declarationsOf(r.body).flatMap(([, value]) => (IMPORTANT.test(value) ? [{ line: r.line }] : []))),
    (n) => `!important in ${counted(n, 'declaration')}`,
    'lower the weight of the rule it fights, with :where()',
  );

/** What makes two rules the same: where they stand, what they style and what they say. */
export const identityOf = ({ selector, body, around }: Rule) =>
  JSON.stringify([around, listOf(selector).join(), declarationsOf(body)]);

const duplicate: Check = ({ rules }, { firstOf }) =>
  found(
    'duplicate-rule',
    rules.filter((r) => isStyle(r) && declarationsOf(r.body).length > 0 && firstOf(r) !== r),
    (n) => `${counted(n, 'rule')} written again, word for word`,
    'keep one',
  );

/** Only where a class, a tag, or the two together, is on no element that the sheet styles. A state,
    an attribute and how elements stand to each other are not judged. */
const unmatched: Check = ({ rules, reach }, { matches }) =>
  reach === undefined
    ? undefined
    : found(
        'unmatched-rule',
        rules.filter(
          (r) => isStyle(r) && !/[\\&%]/.test(r.selector) && listOf(r.selector).every((s) => !matches(reach, s)),
        ),
        (n) => `${counted(n, 'rule')} that ${n === 1 ? 'matches' : 'match'} nothing in any state`,
        'delete what no screen needs',
      );

const LAYOUT = /^(top|right|bottom|left|inset|width|height|(min|max)-(width|height)|margin|padding)(-[a-z]+)*$/;
const inTransition = (value: string) =>
  value
    .replace(/\([^()]*\)/g, '')
    .split(/[\s,]+/)
    .some((word) => LAYOUT.test(word));

const moves = (rule: Rule) =>
  declarationsOf(rule.body).some(([name, value]) =>
    isInKeyframes(rule) ? LAYOUT.test(name) : /^(-webkit-)?transition(-property)?$/.test(name) && inTransition(value),
  );

/** A motion is told once, however many of its steps move. */
const layoutMotion: Check = ({ rules }) => {
  const motion = (r: Rule) => (isInKeyframes(r) ? r.around.filter(isKeyframes).join() : String(r.at));
  const each = new Map(rules.filter(moves).map((r) => [motion(r), r]));
  return found(
    'layout-motion',
    [...each.values()],
    (n) => `${counted(n, 'motion')} moving positions or sizes`,
    'move transform and opacity instead, which the browser draws without laying out again',
  );
};

/** A small icon may stand in the file: build tools paste pictures up to this size by themselves. */
const SMALL = 4096;
const PASTED = /data:image\/[^"')]*/gi;
const isPasted = (text: string) => [...text.matchAll(PASTED)].some(([address]) => address.length > SMALL);

const pasted: Check = ({ nodes, rules }) =>
  found(
    'pasted-picture',
    [
      ...nodes.filter(({ attrs }) => [...attrs.values()].some(isPasted)).map(at),
      ...rules.filter((r) => isPasted(r.body)).map(({ line }) => ({ line })),
    ],
    (n) => `${counted(n, 'picture')} over 4 KB pasted in as text`,
    'make it a file in assets/, which a browser keeps',
  );

const at = (node: Node): Place => ({ line: node.line, node });

const unsized: Check = ({ nodes }, { reserved }) =>
  found(
    'unsized-picture',
    nodes
      .filter((node) => node.tag === 'img' && !(node.attrs.has('width') && node.attrs.has('height')) && !reserved(node))
      .map(at),
    (n) => `${counted(n, 'picture')} without a width and height`,
    'write both, so the page does not jump when it loads',
  );

const inline: Check = ({ nodes }) =>
  found(
    'inline-style',
    nodes.filter(({ attrs }) => attrs.has('style')).map(at),
    (n) => `${counted(n, 'style attribute')}`,
    'use a class: a site with a strict security policy does not apply it',
  );

const checks: Check[] = [important, duplicate, unmatched, layoutMotion, pasted, unsized, inline];

export const findingsIn = (source: Source, reading: Reading): RuleFinding[] =>
  checks.flatMap((check) => {
    const said = check(source, reading);
    return said ? [{ ...said, path: source.path }] : [];
  });
