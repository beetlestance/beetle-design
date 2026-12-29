/* The cause of each finding asked about, and CSS that was tried and mends it. Smallest change
   first, a bounded number of tries; with none that works, no fix is said, and a cause only where
   the style itself shows it. */
import { CSS_MAX, lookKey, TEXT_MAX, type Explained, type Wanted } from '../protocol.js';
import { lookOver, told, type Seen } from '../checks/look.js';
import { textNodes } from '../checks/visible.js';
import { candidatesOn, PLANS, type Candidate } from './causes.js';
import { declared, designRules } from './declared.js';
import { namesOnly, selectorOf, type Selector } from './selector.js';
import { cssOf, works, type CssRule } from './trial.js';

/** Elements looked at around the one that broke, and tries for one finding. */
const AROUND_MAX = 30;
const TRIES_MAX = 60;
/** What is not reached in this long is left for another asking. */
const BUDGET_MS = 10_000;
const LEVELS_UP = 5;

/** What holds text, a few steps into a neighbour. */
const inside = (el: Element, depth: number): Element[] =>
  [...el.children].flatMap((c) => [
    ...(textNodes(c).length > 0 || c.children.length > 1 ? [c] : []),
    ...(depth > 1 ? inside(c, depth - 1) : []),
  ]);

/** The neighbours of one element, and what holds them together. */
function near(el: Element): Element[] {
  const holder = el.parentElement;
  if (!holder) return [];
  const beside = [...holder.children].filter((c) => c !== el).slice(0, 8);
  const parts = beside.flatMap((c) => [c, ...inside(c, 2)]);
  return holder === document.body ? parts : [...parts, holder];
}

/** What may take the room of an element: what is in it, what holds it, and their neighbours.
    Nearest first. */
function around(found: Seen): Element[] {
  const out = new Set<Element>([...(found.other ? [found.other] : []), ...inside(found.element, 3)]);
  let at: Element | null = found.element;
  for (let up = 0; at && at !== document.body && up < LEVELS_UP; up += 1, at = at.parentElement)
    for (const part of near(at)) out.add(part);
  out.delete(found.element);
  return [...out].slice(0, AROUND_MAX);
}

interface Try {
  candidate: Candidate;
  rules: CssRule[];
}

/** The design's own rule that sets one of these is the one to edit, when it names only this kind
    of part; else the part's own name, and that rule after it, which may weigh more. */
function selectorsOf({ element, declarations }: Candidate, sheet: CSSStyleRule[]): Selector[] {
  const own = selectorOf(element);
  const theirs = declarations.flatMap(([property]) => declared(sheet, element, property)?.selector ?? [])[0];
  if (!theirs || theirs.includes(',') || theirs === own?.said) return own ? [own] : [];
  const written = { said: theirs, applied: theirs };
  if (!own) return [written];
  return namesOnly(theirs, element) ? [written, own] : [own, written];
}

const asTries = (candidate: Candidate, sheet: CSSStyleRule[]): Try[] =>
  selectorsOf(candidate, sheet).map((selector) => ({
    candidate,
    rules: [{ selector, declarations: candidate.declarations }],
  }));

/** Fewest declarations first; among equals, nearest the element first. */
const smallest = (tries: Try[]) =>
  [...tries].sort(
    (a, b) =>
      a.rules.reduce((n, r) => n + r.declarations.length, 0) - b.rules.reduce((n, r) => n + r.declarations.length, 0),
  );

/** One rule on the part itself with one on what takes its room, when neither does it alone. */
function pairs(own: Try[], others: Try[]): Try[] {
  const first = own[0];
  if (!first) return [];
  return others
    .filter((t) => t.candidate.element !== first.candidate.element)
    .map((t) => ({
      candidate: { ...t.candidate, cause: `${first.candidate.cause} ${t.candidate.cause}` },
      rules: [...first.rules, ...t.rules],
    }));
}

function triesFor(found: Seen, sheet: CSSStyleRule[]) {
  const plan = PLANS[found.rule];
  if (!plan) return { own: [], all: [] };
  const make = (el: Element, of: typeof plan.own) => candidatesOn(el, of, sheet).flatMap((c) => asTries(c, sheet));
  const own = make(found.element, plan.own);
  const others = around(found).flatMap((el) => make(el, plan.around));
  const single = smallest([...own, ...others]).slice(0, TRIES_MAX - 12);
  return { own, all: [...single, ...pairs(own, smallest(others)).slice(0, 12)] };
}

interface Page {
  screenPath: string;
  before: ReadonlyMap<string, Seen>;
  sheet: CSSStyleRule[];
  /** Fixes that worked, tried first on the others: one fault is often several findings. */
  good: Try[];
}

/** `cut` when the time ran out before its tries did and none had worked. */
function explainOne(page: Page, found: Seen, late: () => boolean): { answer: Explained; cut: boolean } {
  const { own, all } = triesFor(found, page.sheet);
  const key = lookKey(found);
  let cut = false;
  const stops = (t: Try) => (cut = late()) || works(t.rules, key, page.before, page.screenPath);
  const last = [...page.good, ...all].find(stops);
  const hit = cut ? undefined : last;
  if (hit && !page.good.includes(hit)) page.good.push(hit);
  const cause = hit?.candidate.cause ?? own.find((t) => t.candidate.sure)?.candidate.cause;
  const answer = { ...told(found), cause: cause?.slice(0, TEXT_MAX) ?? null, fix: hit ? fixOf(hit) : null };
  return { answer, cut };
}

/** CSS too long to say is as good as none. */
function fixOf({ rules }: Try): string | null {
  const css = cssOf(rules);
  return css.length <= CSS_MAX ? css : null;
}

export function explain(screenPath: string, wanted: Wanted[]): Explained[] {
  const before = new Map(lookOver(screenPath).map((f) => [lookKey(f), f]));
  const page: Page = { screenPath, before, sheet: designRules(), good: [] };
  const end = performance.now() + BUDGET_MS;
  const late = () => performance.now() > end;
  const out: Explained[] = [];
  for (const asked of wanted) {
    const found = before.get(lookKey(asked));
    if (!found) continue;
    const { answer, cut } = explainOne(page, found, late);
    // One that takes all the time by itself is told without a fix; another is asked for again.
    if (cut && out.length > 0) break;
    out.push(answer);
    if (late()) break;
  }
  return out;
}
