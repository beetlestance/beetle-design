/* What a design's files should not hold, by how they are written: one finding for a rule and a file.
   Each says only what the file proves; what depends on the drawing is the worker's to measure
   (web/frame/checks/built.ts). */
import { counted } from '../../checks/problems.js';
import { compoundsOf, declarationsOf, isInKeyframes, isKeyframes, isStyle, listOf, type Rule } from './css.js';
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
  places: Place[];
}

type Check = (source: Source, reading: Reading) => Omit<RuleFinding, 'path'> | undefined;

/** A finding for the places there are; none without any. */
function found(rule: string, places: Place[], title: (n: number) => string, fix: string) {
  return places.length > 0 ? { rule, places, title: title(places.length), fix } : undefined;
}

const LINES = 200;

const tooLong: Check = ({ lines }) =>
  lines > LINES
    ? { rule: 'long-file', places: [{ line: LINES + 1 }], title: `${lines} lines`, fix: 'split it: one file, one job' }
    : undefined;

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

const twice = (names: readonly string[]) => new Set(names).size < names.length;

const repeated: Check = ({ rules }) =>
  found(
    'repeated-class',
    rules.filter((r) => isStyle(r) && listOf(r.selector).some((s) => compoundsOf(s).some((c) => twice(c.classes)))),
    (n) => `${counted(n, 'selector')} repeating a class to win`,
    'write the class once, and lower the weight of the rule it fights',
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

const ROOT_HAS = /(^|[\s,(>+~])(html|body|:root)(?![-\w])[^\s,>+~]*?:has\(/i;

const rootHas: Check = ({ rules }) =>
  found(
    'root-has',
    rules.filter((r) => ROOT_HAS.test(r.selector)),
    (n) => `${counted(n, 'rule')} reading the whole page with :has()`,
    'put the state on the part it changes, or let the state show another part',
  );

/** An element that shows nothing, there for a style to find. */
const markers: Check = ({ nodes }, { asked }) =>
  found(
    'state-marker',
    nodes
      .filter(
        ({ attrs, classes, children, text }) =>
          attrs.get('data-when')?.startsWith('state:') === true &&
          children.length === 0 &&
          !text.trim() &&
          !attrs.has('data-k') &&
          (attrs.has('hidden') || classes.some((name) => name === 'bd-state' || asked.has(name))),
      )
      .map(({ line, parent }) => ({ line, ...(parent && { node: parent }) })),
    (n) => `${counted(n, 'hidden marker')} telling the states apart`,
    'let each state show its own part, or mark the part with data-mark-…',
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

const PASTED = /data:image\//i;

const pasted: Check = ({ nodes, rules }) =>
  found(
    'pasted-picture',
    [
      ...nodes.filter(({ attrs }) => [...attrs.values()].some((v) => PASTED.test(v))).map(at),
      ...rules.filter((r) => PASTED.test(r.body)).map(({ line }) => ({ line })),
    ],
    (n) => `${counted(n, 'picture')} pasted in as text`,
    'put it in assets/ and show it with <img src="assets/…">',
  );

const at = (node: Node): Place => ({ line: node.line, node });

const unsized: Check = ({ nodes }) =>
  found(
    'unsized-picture',
    nodes.filter(({ tag, attrs }) => tag === 'img' && !(attrs.has('width') && attrs.has('height'))).map(at),
    (n) => `${counted(n, 'picture')} without a width and height`,
    'write both, so the page does not jump when it loads',
  );

const inline: Check = ({ nodes }) =>
  found(
    'inline-style',
    nodes.filter(({ attrs }) => attrs.has('style')).map(at),
    (n) => `${counted(n, 'style attribute')}`,
    'use a class, or data-vars for a sample size or place',
  );

const READ = ['alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'aria-valuetext'];
const WORDS = /[\p{L}\p{N}]/u;

const words: Check = ({ nodes }) =>
  found(
    'written-text',
    nodes
      .filter(({ text, attrs }) => WORDS.test(text) || READ.some((name) => WORDS.test(attrs.get(name) ?? '')))
      .map(at),
    (n) => `Text written in the HTML in ${counted(n, 'place')}`,
    'put it in the content and name it with data-k, or data-attr-… for an attribute',
  );

/** Slots and parts hold more than what is written. */
const HOLDS_MORE = /^bd-(slot|part)$/;

/** Whether the element inside could stand there by itself. A state it shows in, that one can take. */
function isSpare({ attrs }: Node, child: Node): boolean {
  const extra = [...attrs.keys()].filter((name) => name !== 'class' && name !== 'data-id');
  if (extra.some((name) => name !== 'data-when')) return false;
  return extra.length === 0 || (child.tag !== 'bd-use' && !child.attrs.has('data-when'));
}

function isIdle(node: Node): boolean {
  const [child] = node.children;
  if (!child || node.children.length > 1 || node.text.trim()) return false;
  if (!/^(div|span)$/.test(node.tag) || HOLDS_MORE.test(child.tag)) return false;
  // A component has one outermost element, whatever it is for.
  return node.parent !== undefined && node.parent.tag !== 'template' && isSpare(node, child);
}

const idle: Check = ({ nodes }, { named }) =>
  found(
    'idle-wrapper',
    nodes.filter((node) => isIdle(node) && !named(node)).map(at),
    (n) => `${counted(n, 'wrapper')} that may not be needed`,
    'no style, words or role gives it a job: take it out if the page looks the same',
  );

const checks: Check[] = [
  ...[tooLong, important, repeated, duplicate, unmatched, rootHas, markers],
  ...[layoutMotion, pasted, unsized, inline, words, idle],
];

export const findingsIn = (source: Source, reading: Reading): RuleFinding[] =>
  checks.flatMap((check) => {
    const said = check(source, reading);
    return said ? [{ ...said, path: source.path }] : [];
  });
