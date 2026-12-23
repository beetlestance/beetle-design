/* Text and controls that lie over each other when nothing asked them to: neither is positioned,
   transformed, pulled by a negative margin or placed in the other's grid cell. */
import { shownElements, type Problem } from './problem.js';
import { across, down, edgesOf, linesOf, seen, textNodes, type Box } from './visible.js';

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

const SIDES = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'] as const;

/** Taken out of the flow, or moved from its place in it: over something else on purpose. */
function lifted(el: Element): boolean {
  const style = getComputedStyle(el);
  if (/^(absolute|fixed|sticky)$/.test(style.position)) return true;
  if (style.position === 'relative' && [style.top, style.left, style.right, style.bottom].some((v) => parseFloat(v)))
    return true;
  if (SIDES.some((side) => parseFloat(style[side]) < 0)) return true;
  return style.transform !== 'none' || style.translate !== 'none' || style.float !== 'none';
}

/** The ancestors of `el` below `top`, itself first. */
function branch(el: Element, top: Element): Element[] {
  const out: Element[] = [];
  for (let at: Element | null = el; at && at !== top; at = at.parentElement) out.push(at);
  return out;
}

function commonOf(a: Element, b: Element): Element {
  let at: Element = a;
  while (!at.contains(b) && at.parentElement) at = at.parentElement;
  return at;
}

/** Both given the same place in one grid. */
function stacked(top: Element, a: Element | undefined, b: Element | undefined): boolean {
  if (!a || !b || !/grid/.test(getComputedStyle(top).display)) return false;
  const place = ({ gridRowStart, gridColumnStart }: CSSStyleDeclaration) => [gridRowStart, gridColumnStart];
  const [mine, other] = [place(getComputedStyle(a)), place(getComputedStyle(b))];
  return !mine.includes('auto') && mine.join() === other.join();
}

function meant(a: Element, b: Element): boolean {
  if (a.contains(b) || b.contains(a)) return true;
  const top = commonOf(a, b);
  const [mine, other] = [branch(a, top), branch(b, top)];
  return [...mine, ...other].some(lifted) || stacked(top, mine.at(-1), other.at(-1));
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
    if (said.has(b.element) || meant(a.element, b.element)) return [];
    said.add(b.element);
    const [w, h] = [across(a.box, b.box), down(a.box, b.box)].map(Math.round);
    return [
      {
        check: 'Overlap',
        rule: 'lies-over-another',
        severity: 'warning',
        element: b.element,
        message: `Lies over ${nameOf(a.element)}, and neither is positioned to.`,
        found: `${w} × ${h} px shared`,
      },
    ];
  });
}
