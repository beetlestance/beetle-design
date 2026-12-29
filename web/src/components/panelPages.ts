/* The tabs of the right panel are pages too: a press slides what the old tab showed out and what the
   new one shows in, under the tabs and over the foot, which stay. What leaves is an inert copy. */
import { atOnce, EASE, seconds } from './motion.js';

const STAY = '.thread-head, .pt-scoperow, .ap-foot';

interface Page {
  copy: HTMLElement;
  way: number;
  at: number;
  scrolled: number;
}

let left: Page | undefined;
/** Ends the turn under way. */
let finish: (() => void) | undefined;

/** How long after the press the new tab may still be drawn. */
const WITHIN = 600;

const pages = (panel: Element) =>
  [...panel.children].filter((child): child is HTMLElement => child instanceof HTMLElement && !child.matches(STAY));

/** Where the pages show: between what stays at the top and the foot. */
function room(panel: HTMLElement): string {
  const box = panel.getBoundingClientRect();
  const heads = [...panel.querySelectorAll(':scope > :is(.thread-head, .pt-scoperow)')];
  const top = Math.max(box.top, ...heads.map((head) => head.getBoundingClientRect().bottom));
  const foot = panel.querySelector(':scope > .ap-foot')?.getBoundingClientRect().top ?? box.bottom;
  return `inset(${top - box.top}px 0 ${Math.max(0, box.bottom - foot)}px 0)`;
}

/** Before the press is answered: the page as it stands. */
function keep(tab: HTMLElement) {
  left = undefined;
  const panel = tab.closest<HTMLElement>('.rv-comments');
  const tabs = [...(tab.parentElement?.children ?? [])];
  const from = tabs.findIndex((one) => one.getAttribute('aria-current') === 'true');
  const way = Math.sign(tabs.indexOf(tab) - from);
  if (!panel || from < 0 || way === 0 || atOnce()) return;
  // One turn at a time: two copies would lie over each other.
  finish?.();
  const box = panel.getBoundingClientRect();
  const copy = panel.cloneNode(true) as HTMLElement;
  for (const one of copy.querySelectorAll<HTMLElement>(`:is(${STAY})`)) one.style.visibility = 'hidden';
  for (const one of copy.querySelectorAll('[id]')) one.removeAttribute('id');
  copy.removeAttribute('id');
  copy.classList.add('is-leaving');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    boxSizing: 'border-box',
    inset: 'auto',
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    overflow: 'hidden',
    background: 'none',
    boxShadow: 'none',
    clipPath: room(panel),
  });
  left = { copy, way, at: performance.now(), scrolled: panel.scrollTop };
}

addEventListener(
  'click',
  (event) => {
    const tab = (event.target as Element).closest?.<HTMLElement>('.pt-tab');
    if (tab) keep(tab);
  },
  { capture: true },
);

/** The new tab is drawn: `head` is in its panel. */
export function turnPage(head: Element | null): void {
  const page = left;
  const panel = head?.closest<HTMLElement>('.rv-comments');
  left = undefined;
  if (!page || !panel || performance.now() - page.at > WITHIN) return;
  const { copy, way, scrolled } = page;
  const timing = { duration: 2 * seconds('short') * 1000, easing: `cubic-bezier(${EASE.join(', ')})` };
  panel.after(copy);
  copy.scrollTop = scrolled;
  panel.style.overflowX = 'hidden';
  const goes = [{ translate: '0 0' }, { translate: `${way * -100}% 0` }];
  const comes = [{ translate: `${way * 100}% 0` }, { translate: '0 0' }];
  const running = [
    ...pages(copy).map((one) => one.animate(goes, { ...timing, fill: 'both' })),
    ...pages(panel).map((one) => one.animate(comes, timing)),
  ];
  const over = () => {
    if (finish !== over) return;
    finish = undefined;
    for (const one of running) one.cancel();
    copy.remove();
    panel.style.removeProperty('overflow-x');
  };
  finish = over;
  void Promise.allSettled(running.map((one) => one.finished)).then(over);
}
