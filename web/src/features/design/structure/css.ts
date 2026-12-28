/* A design's style sheets read rule by rule, with the line of each, and what their selectors name. */
import { BLANK, GROUP, written } from '../styles.js';
import { lineCounter, type Style } from './markup.js';

export interface Rule {
  /** As written, without comments. */
  selector: string;
  /** Its declarations, without comments and without the rules inside it. */
  body: string;
  /** Where it is in the sheet. */
  at: number;
  line: number;
  /** The groups and rules around it, outermost first. */
  around: readonly string[];
}

const plain = (css: string) => css.replace(BLANK, (c) => c.replace(/[^\n]/g, ' '));
export const squeezed = (text: string) => text.replace(/\s+/g, ' ').trim();

type Found = Omit<Rule, 'line'>;

/** Rules in the order they start; `css` has no comments, so that its places stay those of the file. */
function* rulesIn(css: string, offset: number, around: readonly string[]): Generator<Found> {
  let at = offset;
  for (const { text, block } of written(css)) {
    if (block) yield* blockIn(block, at, around);
    at += text.length;
  }
}

function* blockIn(
  { prelude, inner }: { prelude: string; inner: string },
  start: number,
  around: readonly string[],
): Generator<Found> {
  // Inside a rule, its declarations stand before the next rule's selector.
  const own = prelude.slice(prelude.lastIndexOf(';') + 1);
  const selector = squeezed(own);
  const at = start + prelude.length - own.trimStart().length;
  const inside = start + prelude.length + 1;
  const holds = inner.includes('{');
  // A group is told only where it holds a rule's own declarations.
  if (!GROUP.test(own) || (!holds && around.length > 0 && inner.trim()))
    yield { selector, body: holds ? inner.replace(/[^;{}]*\{[^{}]*\}/g, '') : inner, at, around };
  if (holds) yield* rulesIn(inner, inside, [...around, selector]);
}

export function readStyle({ css, line }: Style): Rule[] {
  const lineAt = lineCounter(css, line);
  return [...rulesIn(plain(css), 0, [])].map((rule) => ({ ...rule, line: lineAt(rule.at) }));
}

/** `[property, value]` of each declaration. */
export const declarationsOf = (body: string): [string, string][] =>
  body.split(/;(?![^(]*\))/).flatMap((part): [string, string][] => {
    const colon = part.indexOf(':');
    return colon < 0 ? [] : [[part.slice(0, colon).trim().toLowerCase(), squeezed(part.slice(colon + 1))]];
  });

export const isKeyframes = (selector: string) => /^@(-webkit-)?keyframes\b/i.test(selector);
export const isInKeyframes = ({ around }: Rule) => around.some(isKeyframes);
/** One that styles elements. */
export const isStyle = (rule: Rule) => !rule.selector.startsWith('@') && !isInKeyframes(rule);

/** A selector list's selectors. */
export function listOf(selectors: string): string[] {
  const out = [''];
  let depth = 0;
  for (const c of selectors) {
    if ('(['.includes(c)) depth += 1;
    if (')]'.includes(c)) depth -= 1;
    if (c === ',' && depth === 0) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** What one element is asked to be. */
export interface Compound {
  tag: string | undefined;
  classes: string[];
}

const NAME = '-?[_a-zA-Z\\u00a0-\\uffff][-\\w\\u00a0-\\uffff]*';

function compound(text: string): Compound {
  return {
    tag: new RegExp(`^(${NAME}|\\*)`).exec(text)?.[1]?.toLowerCase(),
    classes: [...text.matchAll(new RegExp(`\\.(${NAME})`, 'g'))].map(([, name = '']) => name),
  };
}

/** Each element a selector names, the one it styles last. What stands in brackets is left out: it
    is not read here, so nothing is said of it. */
export function compoundsOf(selector: string): Compound[] {
  let bare = selector.replace(/\[[^\]]*\]/g, '[]');
  for (let before = ''; before !== bare;) [before, bare] = [bare, bare.replace(/\([^()]*\)/g, '')];
  return bare
    .split(/\s*[>+~]\s*|\s+/)
    .filter(Boolean)
    .map(compound);
}
