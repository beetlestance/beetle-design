/* Everything Break UI finds on one page. The rules of Checks that depend on content, and its own.
   The frame says what is on the page; the app tells what the page as designed did not have. */
import { FINDINGS_MAX, lookKey, TEXT_MAX, type Level, type LookFinding, type Rule } from '../protocol.js';
import { clipping } from './clipping.js';
import { formatting } from './formatting.js';
import { kept, once } from './measures.js';
import { overflow } from './overflow.js';
import { overlap } from './overlap.js';
import { anchorOf, type Problem } from './problem.js';
import { outOfReach } from './reach.js';
import { squashed, wrappedBadges, type Found } from './shape.js';
import { spill } from './spill.js';
import { touching } from './touching.js';
import { brokenWords, hiddenLines, lettersCut, unread } from './words.js';
import { outerNamed, rowIndex } from '../address.js';
import { copyOf } from '../marks.js';
import { partOf } from './part.js';

const SAID: Record<Rule, [Level, string]> = {
  'page-scrolls-sideways': ['broken', 'The page scrolls sideways'],
  'out-of-reach': ['broken', 'Out of reach'],
  'text-cut-off': ['broken', 'Text is cut off'],
  'text-spills-out': ['broken', 'Spills out of its box'],
  'lies-over-another': ['broken', 'Lies over another part'],
  'unformatted-value': ['broken', 'Shows an unformatted value'],
  'scrolls-both-ways': ['ugly', 'Scrolls sideways too'],
  'touches-neighbour': ['ugly', 'Touches what is beside it'],
  squashed: ['ugly', 'Squashed out of shape'],
  'badge-wraps': ['ugly', 'Wraps inside its badge'],
  'word-broken': ['ugly', 'Broken inside a word'],
  'letters-cut': ['ugly', 'Letters are cut'],
  'cut-no-way-to-read': ['fragile', 'Cut off, with no way to read it'],
};

/** A problem with the elements it is on. */
export interface Seen extends Omit<LookFinding, 'copy' | 'part'> {
  element: Element;
  other: Element | undefined;
  screenPath: string;
}

type Raw = Found & { rule: Rule };

const named = (rule: Rule, found: Found[]): Raw[] => found.map((f) => ({ ...f, rule }));

const fromChecks = (problems: Problem[]): Raw[] =>
  problems.map(({ rule, element, other, message }) => ({ rule: rule as Rule, element, other, happens: message }));

// Both reports read these rules in one stable measurement pass. The
// overflow selectors and the order of each report remain different.
export function commonProblems(cleanText = false) {
  return kept('common problems', document.body, () => {
    const clipped = clipping();
    return {
      text: cleanText ? [] : formatting(),
      layout: [...clipped, ...lettersCut(clipped), ...spill(), ...overlap()],
    };
  });
}

function everything(): Raw[] {
  const { layout, text } = commonProblems();
  return [
    ...fromChecks([...overflow('innermost'), ...layout, ...text]),
    ...named('text-cut-off', hiddenLines()),
    ...named('out-of-reach', outOfReach()),
    ...named('squashed', squashed()),
    ...named('badge-wraps', wrappedBadges()),
    ...named('word-broken', brokenWords()),
    ...named('cut-no-way-to-read', unread()),
    ...named('touches-neighbour', touching()),
  ];
}

const rowOf = (el: Element) => {
  const named = el.closest('[data-id]');
  return (named && rowIndex(named)) ?? null;
};

function seenAs({ rule, element, other, happens, level: own }: Raw, screenPath: string): Seen {
  // A finding becomes a comment with its row, so it is named where a comment on it would be.
  const anchors = [element, other].flatMap((el) => {
    const named = el && outerNamed(el);
    return named ? (anchorOf(named, screenPath) ?? []) : [];
  });
  const [usual, message] = SAID[rule];
  const said = happens.length > TEXT_MAX ? `${happens.slice(0, TEXT_MAX - 1)}…` : happens;
  const where = { anchors, row: rowOf(element), element, other, screenPath };
  return { rule, level: own ?? usual, message, happens: said, count: 1, ...where };
}

const rank = ({ level }: Seen) => ['broken', 'ugly', 'fragile'].indexOf(level);

const cutOff = (): Raw[] => [...fromChecks(clipping()), ...named('text-cut-off', hiddenLines())];
const scrolling = () => fromChecks(overflow('innermost'));

/** The checks that can say each rule, for asking about one of them alone. */
const BY_RULE: Record<Rule, () => Raw[]> = {
  'page-scrolls-sideways': scrolling,
  'scrolls-both-ways': scrolling,
  'out-of-reach': () => named('out-of-reach', outOfReach()),
  'text-cut-off': cutOff,
  'text-spills-out': () => fromChecks(spill()),
  'lies-over-another': () => fromChecks(overlap()),
  'unformatted-value': () => fromChecks(formatting()),
  'touches-neighbour': () => named('touches-neighbour', touching()),
  squashed: () => named('squashed', squashed()),
  'badge-wraps': () => named('badge-wraps', wrappedBadges()),
  'word-broken': () => named('word-broken', brokenWords()),
  'letters-cut': () => fromChecks(lettersCut(clipping())),
  'cut-no-way-to-read': () => named('cut-no-way-to-read', unread()),
};

/** Whether the page has this problem, by `lookKey`: far less to read than all of them. */
export const has = (rule: Rule, key: string, screenPath: string): boolean =>
  BY_RULE[rule]().some((raw) => raw.rule === rule && lookKey(seenAs(raw, screenPath)) === key);

/** Worst first; equal problems on one element, or on the copies of a list's row, are one. It
    changes nothing on the page. */
export function lookOver(screenPath: string): Seen[] {
  return once(() => {
    const out = new Map<string, Seen>();
    for (const raw of everything()) {
      const found = seenAs(raw, screenPath);
      const key = lookKey(found);
      const known = out.get(key);
      if (known) known.count += 1;
      else out.set(key, found);
    }
    return [...out.values()].sort((a, b) => rank(a) - rank(b));
  });
}

/** Read only for what is told: a fix is tried over many looks. */
const told = ({ rule, level, message, happens, anchors, row, count, element, screenPath }: Seen): LookFinding => ({
  ...{ rule, level, message, happens, anchors, row, count },
  copy: copyOf(element, screenPath),
  part: partOf(element),
});

export function looked(screenPath: string): { findings: LookFinding[]; dropped: number } {
  const all = lookOver(screenPath);
  return {
    findings: once(() => all.slice(0, FINDINGS_MAX).map(told)),
    dropped: Math.max(0, all.length - FINDINGS_MAX),
  };
}

export { told };
