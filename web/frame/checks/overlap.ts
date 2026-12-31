/* Text and controls that lie over each other when nothing asked them to: neither is positioned or
   transformed, pulled that far by a negative margin or placed in the other's grid cells. */
import { styleOf } from './measures.js';
import { shownElements, type Problem } from './problem.js';
import { across, branch, commonOf, down, edgesOf, linesOf, placed, seen, textNodes, type Box } from './visible.js';

/** Letters of tight type touch; two things over each other share more. */
const SLACK = 3;
const CONTROL = 'button, a[href], input, select, textarea, [role="button"], [role="checkbox"], [role="switch"]';

interface Thing {
  element: Element;
  box: Box;
}

/** One box, or one for each line of a link that wraps. */
const boxesOf = (el: Element): Box[] =>
  [...el.getClientRects()].map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));

/** Text by its lines, a control by its boxes too; only the part on screen. */
function things(): Thing[] {
  return shownElements().flatMap((element) => {
    const control = element.matches(CONTROL);
    if (!control && textNodes(element).length === 0) return [];
    const edges = edgesOf(element);
    const boxes = [...(control ? boxesOf(element) : []), ...linesOf(element)];
    return boxes.flatMap((box) => {
      const box2 = seen(box, edges);
      return box2 ? [{ element, box: box2 }] : [];
    });
  });
}

type Way = 'Row' | 'Column';

/** The numbers, from 1, of the rows or columns a grid area covers. */
function areaCells(grid: CSSStyleDeclaration, name: string, way: Way): number[] {
  const rows = [...grid.gridTemplateAreas.matchAll(/"([^"]+)"/g)].map(([, row]) => (row ?? '').trim().split(/\s+/));
  const lines = way === 'Row' ? rows : (rows[0] ?? []).map((_, at) => rows.map((row) => row[at]));
  return lines.flatMap((line, at) => (line.includes(name) ? [at + 1] : []));
}

/** The lines an item was placed between, or none when the grid places it by itself. A line that
    cannot be read from the styles, such as a named one, is taken as the edge of the grid. */
function cellsOf(grid: CSSStyleDeclaration, el: Element, way: Way): [number, number] | null {
  const style = styleOf(el);
  const [start, end] = [style[`grid${way}Start`], style[`grid${way}End`]];
  if (start === 'auto') return null;
  const from = Number(start) || areaCells(grid, start, way)[0] || 1;
  if (end === 'auto') return [from, from + 1];
  const span = /^span (\d+)$/.exec(end)?.[1];
  if (span) return [from, from + Number(span)];
  const last = areaCells(grid, end, way).at(-1);
  return [from, last ? last + 1 : Number(end) > 0 ? Number(end) : Infinity];
}

/** Both placed in one grid, in cells they share. */
function stacked(top: Element, a: Element | undefined, b: Element | undefined): boolean {
  const grid = styleOf(top);
  if (!a || !b || !/grid/.test(grid.display)) return false;
  return (['Row', 'Column'] as const).every((way) => {
    const [mine, other] = [cellsOf(grid, a, way), cellsOf(grid, b, way)];
    return mine && other && mine[0] < other[1] && other[0] < mine[1];
  });
}

/** A negative margin that pulls towards the other, and about as far as the two share. */
function pulled(el: Element, mine: Box, other: Box): boolean {
  const style = styleOf(el);
  const deep = { x: across(mine, other) - SLACK, y: down(mine, other) - SLACK };
  const after = {
    x: mine.left + mine.right > other.left + other.right,
    y: mine.top + mine.bottom > other.top + other.bottom,
  };
  const covers = (margin: string, depth: number) => parseFloat(margin) < 0 && depth <= -parseFloat(margin);
  return (
    covers(after.x ? style.marginLeft : style.marginRight, deep.x) ||
    covers(after.y ? style.marginTop : style.marginBottom, deep.y)
  );
}

function meant({ element: a, box: one }: Thing, { element: b, box: two }: Thing): boolean {
  if (a.contains(b) || b.contains(a)) return true;
  const top = commonOf(a, b);
  const [mine, other] = [branch(a, top), branch(b, top)];
  if ([...mine, ...other].some(placed) || stacked(top, mine.at(-1), other.at(-1))) return true;
  return mine.some((el) => pulled(el, one, two)) || other.some((el) => pulled(el, two, one));
}

/** Two that start within each other's height, found from the top down. */
function* touching(all: Thing[]): Generator<[Thing, Thing]> {
  const sorted = [...all].sort((a, b) => a.box.top - b.box.top);
  for (const [i, a] of sorted.entries()) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j] as Thing;
      if (b.box.top > a.box.bottom - SLACK) break;
      if (down(a.box, b.box) > SLACK && across(a.box, b.box) > SLACK) yield [a, b];
    }
  }
}

const nameOf = (el: Element) => {
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text) return `“${text.length > 40 ? `${text.slice(0, 39)}…` : text}”`;
  return `a ${el.tagName.toLowerCase()}`;
};

export function overlap(): Problem[] {
  const said = new Set<Element>();
  const out: Problem[] = [];
  for (const [a, b] of touching(things())) {
    if (said.has(b.element) || meant(a, b)) continue;
    said.add(b.element);
    const [w, h] = [across(a.box, b.box), down(a.box, b.box)].map(Math.round);
    out.push({
      check: 'Overlap',
      rule: 'lies-over-another',
      severity: 'warning',
      element: b.element,
      other: a.element,
      message: `Lies over ${nameOf(a.element)}, and neither is positioned to.`,
      found: `${w} × ${h} px shared`,
    });
  }
  return out;
}
