/* A sheet of components (the viewer's `componentBoard.ts`) draws each kind in a cell of its own,
   marked `data-bd-cell`, with no screen around it: what a state would open is shown where it
   stands, and what would stand over the page is set into its cell. */

import { fetchNow } from './fetched.js';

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

type Rgba = [red: number, green: number, blue: number, alpha: number];

let probe: CanvasRenderingContext2D | null | undefined;

/** A computed colour, however it is written; see-through where it cannot be told. */
function rgbaOf(colour: string): Rgba {
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!probe) return [0, 0, 0, 0];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = 'transparent';
  probe.fillStyle = colour;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

const linear = (part: number) => (part <= 10 ? part / 3294.6 : ((part / 255 + 0.055) / 1.055) ** 2.4);
const light = ([r, g, b]: Rgba) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** WCAG's contrast of two colours. */
function contrast(one: Rgba, other: Rgba) {
  const [low = 0, high = 0] = [light(one), light(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

/** A kind made to stand on another ground, such as white text for a dark stage, is all but unseen on
    the page's: it gets the page's ink behind it. One with a ground of its own is left as it is. */
function back(cell: HTMLElement, el: HTMLElement) {
  cell.style.removeProperty('background');
  const own = getComputedStyle(el);
  if (own.backgroundImage !== 'none' || rgbaOf(own.backgroundColor)[3] >= 0.5) return;
  const text = rgbaOf(own.color);
  const page = getComputedStyle(document.body);
  const behind = [page, getComputedStyle(document.documentElement)]
    .map((style) => rgbaOf(style.backgroundColor))
    .find((colour) => colour[3] > 0);
  if (text[3] < 0.5 || contrast(text, behind ?? [255, 255, 255, 1]) >= 1.5) return;
  const ink = page.color;
  if (contrast(text, rgbaOf(ink)) < 3) return;
  // Behind the drawing only: the kind's name under it stays on the page.
  const where = `0 ${el.offsetTop}px / 100% ${el.offsetHeight}px no-repeat`;
  cell.style.background = `linear-gradient(${ink}, ${ink}) ${where}`;
}

const SHAPES = 'path,rect,circle,ellipse,line,polyline,polygon,text,image,use';

const boxed = (el: Element) => {
  const { width, height } = el.getBoundingClientRect();
  return width > 0 || height > 0;
};

/** An svg that has its size and nothing in it that shows: every shape is left out or hidden. */
const hollow = (el: Element) => el instanceof SVGSVGElement && ![...el.querySelectorAll(SHAPES)].some(boxed);

/** A picture at the size it is written with, which it has before it is read: the drawing is then
    measured the same whenever that is. */
function written(image: HTMLImageElement) {
  const [width, height] = [image.getAttribute('width'), image.getAttribute('height')];
  if (width && height) set(image, { width: `${width}px`, height: `${height}px` });
}

/** An artwork's cell (`data-bd-cell="art"`). Its pictures are fetched though they are written
    `loading="lazy"`. One that shows nothing takes no room, which the viewer reads as drawing
    nothing. A drawing that takes its size from its place (no width of its own, or a picture with
    none written) gets the cell's. */
function artwork(cell: HTMLElement, el: Element) {
  const images = [...cell.querySelectorAll('img')];
  images.forEach(fetchNow);
  if (hollow(el)) (el as SVGSVGElement).style.setProperty('display', 'none', 'important');
  if (!(el instanceof HTMLElement)) return;
  // Without a box of its own it could be neither measured nor pinned; it then stands at the size
  // its pictures are written with.
  if (getComputedStyle(el).display === 'contents') {
    set(el, { display: 'block' });
    images.forEach(written);
  }
  if (el.offsetWidth > 0 && images.every((image) => image.hasAttribute('width'))) return;
  set(cell, { display: 'block', width: '100%', height: '100%' });
  set(el, { width: '100%' });
}

/** Each drawing shown in its cell, where it stands. */
function openCells(root: ParentNode) {
  for (const cell of root.querySelectorAll<HTMLElement>('[data-bd-cell]')) {
    const el = cell.firstElementChild;
    // Before anything is opened: what takes its width from the cell then draws as it is.
    if (el && cell.dataset.bdCell === 'art') artwork(cell, el);
    if (!(el instanceof HTMLElement)) continue;
    open(el);
    if (AWAY.has(getComputedStyle(el).position)) settle(el);
    for (const inner of el.querySelectorAll<HTMLElement>('*'))
      if (getComputedStyle(inner).position === 'fixed') settle(inner);
  }
}

export function showCells(root: ParentNode) {
  // A cell is a column, where a `flex` written for a row (`flex: 1`) would flatten the drawing.
  for (const el of root.querySelectorAll<HTMLElement>('[data-bd-held] > :first-child')) set(el, { flex: 'none' });
  openCells(root);
  // Once each drawing is where it stays.
  for (const cell of root.querySelectorAll<HTMLElement>('[data-bd-held]'))
    if (cell.firstElementChild instanceof HTMLElement) back(cell, cell.firstElementChild);
}
