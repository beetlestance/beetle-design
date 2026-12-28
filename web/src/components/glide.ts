/* What two views share goes from its box in the old one to its box in the new, as the new takes its
   place (Held.tsx); what only one has comes or goes by itself. The stage between just appears. */
import { atOnce, come, EASE, go, seconds, type Presence } from './motion.js';
import { travel } from './travel.js';

/** The surfaces around the stage, by what they are in each view that has one. */
const PARTS: readonly { in: string; as: Presence }[] = [
  { in: '.rv-path, .chrome-lead, .chrome > .brand', as: 'menu' },
  { in: '.rv-bar, .chrome-tools', as: 'menu' },
  { in: '.rv-dock', as: 'card' },
  { in: '.dz-rail, .mx-panel', as: 'rail' },
  { in: '.rv-comments, .ck-detail', as: 'panel' },
];

/** A copy of `node` where it stands, in copies of what is round it so that its styles still find
    it, to go once the view it was in is off. */
function ghost(node: HTMLElement, kind: Presence): () => void {
  const box = node.getBoundingClientRect();
  const copy = node.cloneNode(true) as HTMLElement;
  const from = [node, ...node.querySelectorAll('*')];
  const to = [copy, ...copy.querySelectorAll('*')];
  const scrolled = from.map((one) => one.scrollTop);
  let whole: HTMLElement = copy;
  for (let up = node.parentElement; up && !up.classList.contains('held'); up = up.parentElement) {
    const round = up.cloneNode(false) as HTMLElement;
    round.removeAttribute('id');
    round.style.display = 'contents';
    round.append(whole);
    whole = round;
  }
  Object.assign(copy.style, {
    position: 'fixed',
    zIndex: '10',
    left: `${box.x}px`,
    top: `${box.y}px`,
    right: 'auto',
    bottom: 'auto',
    width: `${box.width}px`,
    height: `${box.height}px`,
    boxSizing: 'border-box',
    margin: '0',
    transform: 'none',
  });
  return () => {
    document.body.append(whole);
    go(copy, kind, node.scrollTop, whole);
    to.forEach((one, i) => void (scrolled[i] && (one.scrollTop = scrolled[i])));
  };
}

const shown = (view: Element, selector: string) => {
  const node = view.querySelector<HTMLElement>(selector);
  return node?.getBoundingClientRect().width ? node : undefined;
};

function part(old: Element, next: Element, { in: selector, as }: (typeof PARTS)[number]) {
  const from = shown(old, selector);
  const to = shown(next, selector);
  if (from && to) return travelling(to, from.getBoundingClientRect());
  if (from) return ghost(from, as);
  return to && (() => come(to, as));
}

const travelling = (to: HTMLElement, box: DOMRect) => () => travel(to, box, { duration: seconds('move'), ease: EASE });

/** The marks both views have, after the bars they stand in. */
function marks(old: Element, next: Element) {
  return [...next.querySelectorAll<HTMLElement>('.mv-mark')].map((to) => {
    const from = shown(old, `.mv-mark[data-mark='${to.dataset.mark}']`);
    return from && travelling(to, from.getBoundingClientRect());
  });
}

/** Read with both views on the page; what it returns is run once the old one is off. */
export function glide(old: Element, next: Element): () => void {
  if (atOnce()) return () => {};
  const moves = [...PARTS.map((one) => part(old, next, one)), ...marks(old, next)];
  return () => moves.forEach((move) => move?.());
}
