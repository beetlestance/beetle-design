/* Text a reader sees only part of: something around it hides what does not fit, and no ellipsis
   says so. Text hidden whole is taken as meant (a closed panel), and what scrolls can be reached. */
import { styleOf } from './measures.js';
import { shownElements, type Problem } from './problem.js';
import { edgesOf, linesOf, sizeOf, textNodes, type Box, type Edge } from './visible.js';

/** Less than this is a rounding, or the edge of a letter. */
const SLACK = 2;

/** An ellipsis sideways, or after a number of lines, says that there is more. */
function saysSo(el: Element): boolean {
  const style = styleOf(el);
  return style.textOverflow !== 'clip' || !/^(none|)$/.test(style.webkitLineClamp);
}

type Side = 'x' | 'y';
const past = (line: Box, { box }: Edge, side: Side) =>
  side === 'x'
    ? Math.max(line.right - box.right, box.left - line.left)
    : Math.max(line.bottom - box.bottom, box.top - line.top);

/** How far the line runs past the edge that cuts it first; 0 when it fits, scrolls or is all hidden. */
function cutBy(line: Box, edges: Edge[], side: Side): { by: number; edge: Edge } | undefined {
  const size = side === 'x' ? sizeOf(line).width : sizeOf(line).height;
  for (const edge of edges) {
    if (edge[side] === undefined) continue;
    const by = past(line, edge, side);
    if (by <= SLACK) continue;
    return edge[side] === 'cut' && by < size - SLACK ? { by, edge } : undefined;
  }
  return undefined;
}

function clippedText(el: Element): Problem[] {
  // With no text of its own there is no line to cut.
  if (textNodes(el).length === 0) return [];
  const edges = edgesOf(el);
  if (edges.length === 0) return [];
  const cuts = (['x', 'y'] as const).flatMap((side) =>
    linesOf(el).flatMap((line) => {
      const cut = cutBy(line, edges, side);
      return cut && !saysSo(cut.edge.element) && !saysSo(el) ? [{ ...cut, side }] : [];
    }),
  );
  const worst = cuts.sort((a, b) => b.by - a.by)[0];
  if (!worst) return [];
  const px = Math.round(worst.by);
  const { width, height } = sizeOf(worst.edge.box);
  return [
    {
      check: 'Clipping',
      rule: 'text-cut-off',
      severity: 'warning',
      element: el,
      message: `Text is cut off ${worst.side === 'x' ? 'at the side' : 'at the top or bottom'}, without an ellipsis.`,
      found: `${px} px past a box of ${Math.round(width)} × ${Math.round(height)} px`,
    },
  ];
}

export const clipping = (): Problem[] => shownElements().flatMap(clippedText);
