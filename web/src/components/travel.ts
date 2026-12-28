/* One surface, or mark, from a box it had to the one it has now, by its size and `translate`. What
   it holds is laid out as it will be, and the growing surface clips it: nothing is stretched. */
import { animate } from 'motion/mini';

export interface Timing {
  duration: number;
  ease: readonly [number, number, number, number];
}

/** What a move sets on the surface, and takes off again. */
const SET = ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'box-sizing', 'translate'];

const moving = new WeakMap<HTMLElement, () => void>();

const differs = (a: number, b: number) => Math.abs(a - b) > 0.5;

/** Keeps what `node` holds as it is laid out now, while the node itself changes size. */
function pin(node: HTMLElement): () => void {
  const children = [...node.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
  const column = getComputedStyle(node).flexDirection === 'column';
  const widths = column ? children.map((child) => child.getBoundingClientRect().width) : [];
  children.forEach((child, i) => {
    if (column) child.style.width = `${widths[i]}px`;
    else child.style.flexShrink = '0';
  });
  node.classList.add('is-gliding');
  return () => {
    node.classList.remove('is-gliding');
    for (const child of children) child.style.removeProperty(column ? 'width' : 'flex-shrink');
  };
}

/** Sizes `node` as `from` was, and returns the keyframes to its own size. */
function sized(node: HTMLElement, from: DOMRect, to: DOMRect): Record<string, string[]> {
  if (!differs(from.width, to.width) && !differs(from.height, to.height)) return {};
  const width = [`${from.width}px`, `${to.width}px`];
  const height = [`${from.height}px`, `${to.height}px`];
  Object.assign(node.style, {
    boxSizing: 'border-box',
    minWidth: '0',
    minHeight: '0',
    maxWidth: 'none',
    maxHeight: 'none',
    width: width[0],
    height: height[0],
  });
  return { width, height };
}

export function travel(node: HTMLElement, from: DOMRect, timing: Timing): void {
  moving.get(node)?.();
  const to = node.getBoundingClientRect();
  if (
    !to.width ||
    [from.x - to.x, from.y - to.y, from.width - to.width, from.height - to.height].every((d) => !differs(d, 0))
  )
    return;
  const unpin = node.matches('.mv-mark') ? undefined : pin(node);
  const size = sized(node, from, to);
  // Where the node stands at its old size is where the way there starts from.
  const at = node.getBoundingClientRect();
  const translate = [`${from.x - at.x}px ${from.y - at.y}px`, '0px 0px'];
  node.style.translate = translate[0] as string;
  const controls = animate(node, { ...size, translate }, { ...timing, ease: [...timing.ease] });
  const done = () => {
    moving.delete(node);
    for (const property of SET) node.style.removeProperty(property);
    unpin?.();
  };
  moving.set(node, () => {
    controls.cancel();
    done();
  });
  void controls.then(done);
}
