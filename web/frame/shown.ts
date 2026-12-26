/* A sheet of components (the viewer's `componentBoard.ts`) draws each kind in a cell of its own,
   marked `data-bd-cell`, with no screen around it: what a state would open is shown where it
   stands, and what would stand over the page is set into its cell. */

const AWAY = new Set(['fixed', 'absolute']);

/** How an element lays its children out, as far as its other properties tell while it is hidden. */
function displayOf({ flexDirection, gridTemplateColumns, gap, alignItems }: CSSStyleDeclaration): string {
  if (flexDirection === 'column') return 'flex';
  if (gridTemplateColumns !== 'none') return 'grid';
  return gap !== 'normal' || alignItems !== 'normal' ? 'flex' : 'block';
}

const set = (el: HTMLElement, styles: Record<string, string>) => {
  for (const [name, value] of Object.entries(styles)) el.style.setProperty(name, value, 'important');
};

function reveal(el: HTMLElement) {
  const style = getComputedStyle(el);
  if (style.display === 'none') set(el, { display: displayOf(style) });
  if (style.visibility === 'hidden') set(el, { visibility: 'visible' });
  if (style.opacity === '0') set(el, { opacity: '1' });
}

const settle = (el: HTMLElement) => set(el, { position: 'relative', inset: 'auto', margin: '0', transform: 'none' });

const draws = (el: Element) =>
  [el, ...el.querySelectorAll('*')].some((e) => {
    const { width, height } = e.getBoundingClientRect();
    return width > 0 && height > 0;
  });

/** Shows an element, and what is in it for as long as it draws nothing; what the content or a state
    hides by `hidden` stays so. */
function open(el: HTMLElement) {
  reveal(el);
  if (draws(el)) return;
  for (const child of el.children) if (child instanceof HTMLElement && !child.hidden) open(child);
}

export function showCells(root: ParentNode) {
  // A cell is a column, where a `flex` written for a row (`flex: 1`) would flatten the drawing.
  for (const el of root.querySelectorAll<HTMLElement>('[data-bd-held] > :first-child')) set(el, { flex: 'none' });
  for (const cell of root.querySelectorAll('[data-bd-cell]')) {
    const el = cell.firstElementChild;
    if (!(el instanceof HTMLElement)) continue;
    open(el);
    if (AWAY.has(getComputedStyle(el).position)) settle(el);
    for (const inner of el.querySelectorAll<HTMLElement>('*'))
      if (getComputedStyle(inner).position === 'fixed') settle(inner);
  }
}
