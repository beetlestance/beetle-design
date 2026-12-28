/* The parts a move captures (components/motion.ts, styles/motion.css). Each is named only while a
   move runs: a name alone would change how a resting page is layered. A name stands on one element,
   or the browser drops the whole move. Whatever is not named here is the root's. */

/** `said` tells what a part shows: it fades through where that differs, and not otherwise. */
interface Part {
  name: string;
  at: string;
  /** A surface the group draws itself, so that it never dips while what is on it changes. */
  surface?: 'bar' | 'panel';
  /** Not named while Show labels has a strip below the bar, which a surface would cut. */
  plain?: boolean;
  said?: (element: HTMLElement) => string;
}

/** The words and names, the digits left out: a count that changes does not fade its whole surface. */
function words(element: HTMLElement): string {
  const names = [...element.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));
  const scrolled = [element, ...element.querySelectorAll<HTMLElement>('*')].reduce((all, e) => all + e.scrollTop, 0);
  return `${scrolled} ${element.textContent} ${names.join(' ')}`.replace(/\d+/g, scrolled ? '$&' : '');
}

const ONE = '.dz-fit > .dz-fig:only-child';
/** The top bars say nearly the same in every view: they never dim, and what differs changes in place. */
const same = () => '';
const pageOf = (board: HTMLElement) => board.dataset.page ?? words(board);

const PARTS: Part[] = [
  { name: 'board', at: `${ONE} > .dz-fw`, said: pageOf },
  { name: 'caption', at: `${ONE} > figcaption` },
  { name: 'left-panel', at: '.dz-rail, .mx-panel:not([hidden])', surface: 'panel' },
  { name: 'side-panel', at: '.rv-comments', surface: 'panel' },
  { name: 'path-bar', at: '.rv-path', surface: 'bar', said: same },
  { name: 'tools-bar', at: '.rv-bar', surface: 'bar', plain: true, said: same },
  { name: 'tool-dock', at: '.rv-dock:not(.play-pill)', surface: 'bar', plain: true },
  { name: 'float-bar', at: '.bar-float:not(.is-leaving)' },
];

/** What each part on the page shows, and the view itself. */
export type Shot = Map<string, string>;

const main = () => document.querySelector<HTMLElement>('main');
const root = document.documentElement;

/** Which view this is, and what it says outside the parts. */
function viewSaid(): string {
  const view = main();
  return view ? `${view.className.split(' ', 2).join(' ')} ${words(view)}` : '';
}

/** Names the parts there are and says what each shows. */
export function name(): Shot {
  const shot: Shot = new Map([['root', viewSaid()]]);
  const labelled = root.dataset.labels === 'on';
  for (const part of PARTS) {
    if (part.plain && labelled) continue;
    const element = document.querySelector<HTMLElement>(part.at);
    if (!element || element.getClientRects().length === 0) continue;
    element.dataset.vt = part.name;
    element.style.setProperty('view-transition-name', part.name);
    element.style.setProperty('view-transition-class', part.surface ?? 'bare');
    shot.set(part.name, (part.said ?? words)(element));
  }
  return shot;
}

export function unname(): void {
  root.removeAttribute('data-vt-view');
  root.style.removeProperty('view-transition-class');
  for (const element of document.querySelectorAll<HTMLElement>('[data-vt]')) {
    delete element.dataset.vt;
    element.style.removeProperty('view-transition-name');
    element.style.removeProperty('view-transition-class');
  }
}

const viewOf = (said: string | undefined) => said?.split(' ', 2).join(' ');

/** Marks what stayed but says something else, the surfaces that stayed, and another view. */
export function compare(before: Shot, after: Shot): void {
  root.toggleAttribute('data-vt-view', viewOf(before.get('root')) !== viewOf(after.get('root')));
  for (const [part, said] of after) {
    const was = before.get(part);
    if (was === undefined) continue;
    const element = part === 'root' ? root : document.querySelector<HTMLElement>(`[data-vt='${part}']`);
    if (!element) continue;
    const own = element.style.getPropertyValue('view-transition-class').replace('bare', '');
    const classes = [own, 'kept', was === said ? '' : 'changed'];
    element.style.setProperty('view-transition-class', classes.filter(Boolean).join(' '));
  }
}

/** A frame on the page has not drawn what it was asked. */
export const unanswered = () => document.querySelector('main [data-pending]') !== null;

/** The middle of the new view is still on its way: nothing can move to it yet. */
export function pending(): boolean {
  const waits = 'main[data-pending], main [data-pending], main[role="status"], main .msg-going';
  if (document.querySelector(waits)) return true;
  const pictures = document.querySelectorAll<HTMLImageElement>('main img:not([loading="lazy"])');
  return [...pictures].some((picture) => !picture.complete);
}
