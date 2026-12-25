/* Everything Break UI finds on one page. The rules of Checks that depend on content, and its own.
   The frame says what is on the page; the app tells what the page as designed did not have. */
import { FINDINGS_MAX, lookKey, TEXT_MAX, type Level, type LookFinding, type Rule } from '../protocol.js';
import { clipping } from './clipping.js';
import { formatting } from './formatting.js';
import { once } from './measures.js';
import { overflow } from './overflow.js';
import { overlap } from './overlap.js';
import { anchorOf, type Problem } from './problem.js';
import { outOfReach } from './reach.js';
import { squashed, wrappedBadges, type Found } from './shape.js';
import { spill } from './spill.js';
import { touching } from './touching.js';
import { hiddenLines, lettersCut, unread } from './words.js';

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
  'letters-cut': ['ugly', 'Letters are cut'],
  'cut-no-way-to-read': ['fragile', 'Cut off, with no way to read it'],
};

/** A finding with the elements it is on. */
export interface Seen extends LookFinding {
  element: Element;
  other: Element | undefined;
}

type Raw = Found & { rule: Rule };

const named = (rule: Rule, found: Found[]): Raw[] => found.map((f) => ({ ...f, rule }));

const fromChecks = (problems: Problem[]): Raw[] =>
  problems.map(({ rule, element, other, message }) => ({ rule: rule as Rule, element, other, happens: message }));

function everything(): Raw[] {
  const clipped = clipping();
  const checks = [...overflow('innermost'), ...clipped, ...lettersCut(clipped), ...spill(), ...overlap()];
  return [
    ...fromChecks([...checks, ...formatting()]),
    ...named('text-cut-off', hiddenLines()),
    ...named('out-of-reach', outOfReach()),
    ...named('squashed', squashed()),
    ...named('badge-wraps', wrappedBadges()),
    ...named('cut-no-way-to-read', unread()),
    ...named('touches-neighbour', touching()),
  ];
}

const rowOf = (el: Element) => {
  const at = /\.(\d+)$/.exec(el.closest('[data-id]')?.getAttribute('data-id') ?? '')?.[1];
  return at === undefined ? null : Number(at);
};

function seenAs({ rule, element, other, happens }: Raw, screenPath: string): Seen {
  const anchors = [element, other].flatMap((el) => (el ? (anchorOf(el, screenPath) ?? []) : []));
  const [level, message] = SAID[rule];
  const said = happens.length > TEXT_MAX ? `${happens.slice(0, TEXT_MAX - 1)}…` : happens;
  return { rule, level, message, happens: said, anchors, row: rowOf(element), count: 1, element, other };
}

const rank = ({ level }: Seen) => ['broken', 'ugly', 'fragile'].indexOf(level);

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

const told = ({ rule, level, message, happens, anchors, row, count }: Seen): LookFinding => ({
  ...{ rule, level, message, happens },
  ...{ anchors, row, count },
});

export function looked(screenPath: string): { findings: LookFinding[]; dropped: number } {
  const all = lookOver(screenPath);
  return { findings: all.slice(0, FINDINGS_MAX).map(told), dropped: Math.max(0, all.length - FINDINGS_MAX) };
}

export { told };
