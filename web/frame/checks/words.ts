/* Words a reader cannot take in whole: letters cut at the top or bottom, and text cut with an
   ellipsis or after some lines with no way to read the rest. */
import { rectOf, styleOf } from './measures.js';
import { shownElements, type Problem } from './problem.js';
import type { Found } from './shape.js';
import { edgesOf, linesOf, textNodes, type Edge } from './visible.js';

/** Less than this is the soft edge of a letter. */
const SLACK = 1.2;

let pen: CanvasRenderingContext2D | null | undefined;

const CASES: Record<string, (s: string) => string> = {
  uppercase: (s) => s.toUpperCase(),
  lowercase: (s) => s.toLowerCase(),
};

/** How far the ink of these letters goes above and below the top of their line's box. */
function inkOf(text: string, style: CSSStyleDeclaration, height: number) {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return undefined;
  pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const m = pen.measureText(CASES[style.textTransform]?.(text) ?? text);
  const font = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
  if (!font) return undefined;
  // The pen writes at the font's own size; the line may be drawn smaller or larger (a scaled part).
  const scale = height / font;
  return {
    top: scale * (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent),
    bottom: scale * (m.fontBoundingBoxAscent + m.actualBoundingBoxDescent),
  };
}

/** The first edge around that cuts top and bottom; none when it scrolls first. */
function cutter(edges: Edge[]): Edge | undefined {
  const first = edges.find((e) => e.y);
  return first?.y === 'cut' ? first : undefined;
}

/** How far the letters of one text go past the edge, on a line that is partly seen. */
function cutOf(node: Text, style: CSSStyleDeclaration, edge: Edge): number {
  const range = document.createRange();
  range.selectNodeContents(node);
  const top = edge.box.top + parseFloat(styleOf(edge.element).borderTopWidth);
  const bottom = edge.box.bottom - parseFloat(styleOf(edge.element).borderBottomWidth);
  const by = [...range.getClientRects()].map((line) => {
    const middle = line.top + line.height / 2;
    const ink = middle > top && middle < bottom ? inkOf(node.data.trim(), style, line.height) : undefined;
    return ink ? Math.max(top - (line.top + ink.top), line.top + ink.bottom - bottom) : 0;
  });
  return Math.max(0, ...by);
}

function cutLetters(): Found[] {
  return shownElements().flatMap((element) => {
    const texts = textNodes(element);
    const edge = texts.length > 0 ? cutter(edgesOf(element)) : undefined;
    if (!edge) return [];
    const by = Math.max(...texts.map((node) => cutOf(node, styleOf(element), edge)));
    if (by <= SLACK) return [];
    const happens = `The tops or tails of its letters are cut by ${Math.max(1, Math.round(by))} px.`;
    return [{ element, happens }];
  });
}

/** For Checks too: cut ink is cut whatever the design meant, so it needs no page to compare with.
    Text that Clipping already says is cut off is said once. */
export function lettersCut(clipped: Problem[]): Problem[] {
  const said = new Set(clipped.map((p) => p.element));
  return cutLetters()
    .filter((f) => !said.has(f.element))
    .map(({ element, happens }) => ({
      check: 'Clipping',
      rule: 'letters-cut',
      severity: 'warning',
      element,
      message: happens,
      found: `line height ${styleOf(element).lineHeight} at ${styleOf(element).fontSize}`,
    }));
}

const HIDES = /^(hidden|clip)$/;

/** Lines that are wholly out of sight under a box's fixed height. Clipping takes text hidden whole
    as meant; here the same text fitted in the page as designed, or is reported there too. */
export function hiddenLines(): Found[] {
  return shownElements().flatMap((element) => {
    const texts = textNodes(element);
    const edge = texts.length > 0 ? cutter(edgesOf(element)) : undefined;
    if (!edge || /^(auto|scroll)$/.test(styleOf(edge.element).overflowY)) return [];
    if (styleOf(element).textOverflow === 'ellipsis' || !/^(none|)$/.test(styleOf(edge.element).webkitLineClamp))
      return [];
    const lines = linesOf(element);
    const below = lines.filter((line) => line.top >= edge.box.bottom).length;
    const happens = `${below} ${below === 1 ? 'line is' : 'lines are'} hidden below the edge of its box.`;
    return below > 0 && below < lines.length ? [{ element, happens }] : [];
  });
}

/** Cut with a mark that says there is more. */
function isShortened(el: Element): boolean {
  const style = styleOf(el);
  const clamped = !/^(none|)$/.test(style.webkitLineClamp);
  if (clamped) return HIDES.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
  return style.textOverflow === 'ellipsis' && HIDES.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
}

/** A tooltip, or something to press that opens the whole. */
const readable = (el: Element) => el.closest('[title]:not([title=""]), a[href], [data-opens]') !== null;

export function unread(): Found[] {
  return shownElements()
    .filter((el) => isShortened(el) && !readable(el))
    .map((element) => {
      const { width, height } = rectOf(element);
      const said = (element.textContent ?? '').trim();
      const happens =
        `Only the start of ${said.length} characters shows in ${Math.round(width)} × ${Math.round(height)} px, ` +
        'and nothing opens the rest.';
      return { element, happens };
    });
}
