/* What a reader gets of an element beyond its box, its words and the styles Compare lists: what else
   it paints and how it sets what is in it. By it Compare knows an element that has only a new id,
   and one that paints nothing (measure.ts). What is in it without an id of its own counts as part
   of it. */
import { hashOf } from './hash.js';

/** Properties that paint something, or change what is inside, unless they have this value. */
const PAINTS = [
  ['background-image', 'none'],
  ['background-color', 'rgba(0, 0, 0, 0)'],
  ['box-shadow', 'none'],
  ['opacity', '1'],
  ['filter', 'none'],
  ['backdrop-filter', 'none'],
  ['transform', 'none'],
  ['rotate', 'none'],
  ['scale', 'none'],
  ['clip-path', 'none'],
  ['mask-image', 'none'],
  ['mix-blend-mode', 'normal'],
  ['text-decoration-line', 'none'],
] as const;

const SETS = [
  'font-family',
  'font-style',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-transform',
  'padding',
  'object-fit',
  'object-position',
];

const SIDES = ['top', 'right', 'bottom', 'left'];

/** Parts of a drawing that only hold others. */
const HOLDS = new Set(['g', 'a', 'defs', 'symbol', 'switch']);

/** What a shape is drawn with, however it was written or styled. */
const INKED = [
  'display',
  'visibility',
  'opacity',
  'transform',
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-dashoffset',
];

/** Borders and outline. */
function lines(style: CSSStyleDeclaration): string[] {
  return [...SIDES.map((side) => `border-${side}`), 'outline'].flatMap((name) => {
    const [line, width, colour] = ['style', 'width', 'color'].map((p) => style.getPropertyValue(`${name}-${p}`));
    return !line || line === 'none' || width === '0px' ? [] : [`${name} ${line} ${width} ${colour}`];
  });
}

/** What a style writes before or after an element. */
function generated(el: Element): string[] {
  return ['::before', '::after'].flatMap((pseudo) => {
    const style = getComputedStyle(el, pseudo);
    if (['none', 'normal'].includes(style.content) || style.display === 'none') return [];
    const said = ['content', 'width', 'height', 'color', 'background-image', 'background-color', 'box-shadow'];
    return [pseudo, ...said.map((p) => style.getPropertyValue(p)), ...lines(style)];
  });
}

/** Rounded corners or content that runs over, cut off or scrolled. */
function cuts(el: Element, style: CSSStyleDeclaration): string[] {
  if (style.overflowX === 'visible' && style.overflowY === 'visible') return [];
  const over = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
  if (!over && style.borderRadius === '0px') return [];
  return [`cut ${style.overflow} ${style.borderRadius}`];
}

/** A drawing's shapes as written, and the colours they are drawn in. */
function drawing(el: Element): string[] {
  const written = [...el.attributes]
    .filter((a) => !/^(data-|aria-|id$|class$)/.test(a.name))
    .map((a) => `${a.name}=${a.value}`);
  const style = getComputedStyle(el);
  const inked = INKED.map((p) => style.getPropertyValue(p));
  const href = el.getAttribute('href') ?? el.getAttribute('xlink:href');
  const used = el.localName === 'use' && href?.startsWith('#') ? document.getElementById(href.slice(1)) : null;
  const inside = [...el.children, ...(used ? [used] : [])].flatMap(drawing);
  // A group that says nothing of its own draws as its shapes alone would.
  if (HOLDS.has(el.localName) && written.length === 0) return inside;
  return [el.localName, ...written, ...inked, el.children.length ? '' : (el.textContent ?? ''), ...inside, '/'];
}

/** A picture or a field shows what no style says. */
function shows(el: Element): string[] {
  if (el instanceof HTMLImageElement) return ['img', el.currentSrc || (el.getAttribute('src') ?? '')];
  if (el instanceof HTMLInputElement)
    return ['input', el.type, el.value, String(el.checked), String(el.indeterminate), String(el.disabled)];
  if (el instanceof HTMLProgressElement || el instanceof HTMLMeterElement) return [el.localName, String(el.value)];
  const other = ['select', 'textarea', 'canvas', 'video', 'iframe', 'object', 'embed'].includes(el.localName);
  return other ? [el.localName, el.getAttribute('src') ?? '', el.getAttribute('poster') ?? ''] : [];
}

function marker(style: CSSStyleDeclaration): string[] {
  if (style.display !== 'list-item' || style.listStyleType === 'none') return [];
  return [`marker ${style.listStyleType} ${style.color}`];
}

/** What the element's own box paints. */
function boxed(el: Element, style: CSSStyleDeclaration): string[] {
  const set = PAINTS.flatMap(([name, none]) => {
    const value = style.getPropertyValue(name);
    return value === '' || value === none ? [] : [`${name} ${value}`];
  });
  return [...set, ...lines(style), ...generated(el), ...cuts(el, style), ...marker(style), ...shows(el)];
}

function own(el: Element, style: CSSStyleDeclaration): string[] {
  if (!(el instanceof SVGElement)) return boxed(el, style);
  if (el.localName === 'svg') return [...boxed(el, style), ...drawing(el)];
  return HOLDS.has(el.localName) ? [] : drawing(el);
}

function painted(el: Element, style: CSSStyleDeclaration): string[] {
  if (style.display === 'none') return [];
  const inside =
    el instanceof SVGElement
      ? []
      : [...el.children].flatMap((child) =>
          child.hasAttribute('data-id') ? [] : painted(child, getComputedStyle(child)),
        );
  return [...own(el, style), ...inside];
}

/** `like`: a fingerprint of what it paints, and `set` of how its words are set. `bare`: it paints
    nothing but its words. `whole`: a drawing, whose `like` covers all that is in it. */
export function paintOf(el: Element, style: CSSStyleDeclaration) {
  const paints = painted(el, style);
  return {
    like: hashOf(paints.join('\n')),
    set: hashOf(SETS.map((name) => style.getPropertyValue(name)).join('\n')),
    bare: paints.length === 0,
    whole: el.localName === 'svg',
  };
}
