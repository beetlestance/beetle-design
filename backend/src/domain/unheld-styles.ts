/* The styling of shared stylesheets that a component does not hold: rules of styles/ whose last
   part matches an element of a component, or of a list's rows. What would have to move for a part
   to be one file. It reads markup as written; a rule counts when it could match. Pure. */
import { usedBy } from '@beetle-design/contracts/attributes';
import { canMatch, rulesOf, selectorsOf } from './css-rules.js';
import { elementsOf, type Element } from './design-html.js';
import type { Files } from './handoff-parts.js';
import { vocabularyOf } from './screen-differs.js';

export interface Unheld {
  file: string;
  /** How many of its rules match elements of components, and of rows. */
  components: number;
  repeated: number;
  examples: { selector: string; markup: string }[];
}

const MOST_FILES = 20;
const MOST_EXAMPLES = 5;

interface Seen {
  element: Element;
  markup: string;
  row: boolean;
}

const notDrawn = new Set(['template', 'style', 'slot']);

const inside = (el: Element, is: (at: Element) => boolean): boolean =>
  el.parent !== undefined && (is(el.parent) || inside(el.parent, is));

/** The elements of components, and of lists' rows, one for each look they have. */
function subjects(files: Files): Seen[] {
  const found = new Map<string, Seen>();
  for (const [markup, text] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const component = markup.startsWith('components/');
    if (!markup.endsWith('.html')) continue;
    for (const element of elementsOf(text)) {
      const row = inside(element, (at) => at.attrs.has('data-each'));
      const held = component ? inside(element, (at) => at.tag === 'template') : row;
      if (!held || notDrawn.has(element.tag) || usedBy(element.tag) !== undefined) continue;
      const page = vocabularyOf([element]);
      const look = [component, row, element.tag, ...page.classes, ...page.ids, ...page.attributes].join(' ');
      if (!found.has(look)) found.set(look, { element, markup, row });
    }
  }
  return [...found.values()];
}

/** A selector's last compound, and whether anything comes before it. */
function lastPart(selector: string): { last: string; under: boolean } {
  let depth = 0;
  let from = 0;
  const tight = selector.replace(/\s*([>+~])\s*(?![=\d])/g, '$1').trim();
  for (let i = 0; i < tight.length; i += 1) {
    const c = tight[i] as string;
    if ('(['.includes(c)) depth += 1;
    else if (')]'.includes(c)) depth -= 1;
    else if (depth === 0 && ' >+~'.includes(c)) from = i + 1;
  }
  return { last: tight.slice(from), under: from > 0 };
}

/** A part that says which element it means; a bare tag is a base style unless something is before it. */
function points(selector: string): string | undefined {
  const { last, under } = lastPart(selector);
  if (/^(html|body|:root|\*)?(::?[\w-]+(\(.*\))?)*$/.test(last)) return undefined;
  return under || /[.#[]/.test(last) ? last : undefined;
}

function matcher(seen: readonly Seen[]) {
  const pages = seen.map((s) => ({ ...s, page: vocabularyOf([s.element]) }));
  return (selector: string) => {
    const parts = selectorsOf(selector).flatMap((one) => points(one) ?? []);
    return pages.filter(({ page }) => parts.some((part) => canMatch(part, page)));
  };
}

function unheldIn(file: string, css: string, matching: ReturnType<typeof matcher>): Unheld {
  const out: Unheld = { file, components: 0, repeated: 0, examples: [] };
  for (const { selector } of rulesOf(css)) {
    if (selector.startsWith('@')) continue;
    const found = matching(selector);
    const [first] = found;
    if (!first) continue;
    if (found.some((s) => s.markup.startsWith('components/'))) out.components += 1;
    if (found.some((s) => s.row)) out.repeated += 1;
    if (out.examples.length < MOST_EXAMPLES)
      out.examples.push({ selector: selector.slice(0, 200), markup: first.markup });
  }
  return out;
}

export function unheldStyles(files: Files): Unheld[] {
  const matching = matcher(subjects(files));
  return [...files.keys()]
    .filter((path) => path.startsWith('styles/'))
    .sort()
    .map((path) => unheldIn(path, files.get(path) ?? '', matching))
    .filter((found) => found.components + found.repeated > 0)
    .slice(0, MOST_FILES);
}
