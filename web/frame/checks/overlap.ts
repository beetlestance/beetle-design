/* Text and controls that lie over each other when nothing asked them to: neither is positioned or
   transformed, pulled that far by a negative margin or placed in the other's grid cell. */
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

/** Both given the same place in one grid. */
function stacked(top: Element, a: Element | undefined, b: Element | undefined): boolean {
  if (!a || !b || !/grid/.test(styleOf(top).display)) return false;
  const place = ({ gridRowStart, gridColumnStart }: CSSStyleDeclaration) => [gridRowStart, gridColumnStart];
  const [mine, other] = [place(styleOf(a)), place(styleOf(b))];
  return !mine.includes('auto') && mine.join() === other.join();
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
function touching(all: Thing[]): [Thing, Thing][] {
  const sorted = [...all].sort((a, b) => a.box.top - b.box.top);
  const out: [Thing, Thing][] = [];
  sorted.forEach((a, i) => {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j] as Thing;
      if (b.box.top > a.box.bottom - SLACK) break;
      if (down(a.box, b.box) > SLACK && across(a.box, b.box) > SLACK) out.push([a, b]);
    }
  });
  return out;
}

const nameOf = (el: Element) => {
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text) return `“${text.length > 40 ? `${text.slice(0, 39)}…` : text}”`;
  return `a ${el.tagName.toLowerCase()}`;
};

export function overlap(): Problem[] {
  const said = new Set<Element>();
  return touching(things()).flatMap(([a, b]): Problem[] => {
    if (said.has(b.element) || meant(a, b)) return [];
    said.add(b.element);
    const [w, h] = [across(a.box, b.box), down(a.box, b.box)].map(Math.round);
    return [
      {
        check: 'Overlap',
        rule: 'lies-over-another',
        severity: 'warning',
        element: b.element,
        other: a.element,
        message: `Lies over ${nameOf(a.element)}, and neither is positioned to.`,
        found: `${w} × ${h} px shared`,
      },
    ];
  });
}
