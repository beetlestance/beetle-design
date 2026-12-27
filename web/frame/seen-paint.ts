/* What an element paints and how its text is set, from its computed style (seen.ts). */

const NOTHING = new Set(['', 'none', 'normal', 'auto', '0px', 'rgba(0, 0, 0, 0)', 'transparent']);

/** The named properties that say something, as `name:value`. */
function said(style: CSSStyleDeclaration, names: readonly string[]): string {
  let result = '';
  for (const name of names) {
    const value = style.getPropertyValue(name);
    if (!NOTHING.has(value)) result += `${result ? ';' : ''}${name}:${value}`;
  }
  return result;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

function borders(style: CSSStyleDeclaration): string {
  let result = '';
  for (const side of SIDES) {
    const line = style.getPropertyValue(`border-${side}-style`);
    if (line === 'none') continue;
    const width = style.getPropertyValue(`border-${side}-width`);
    if (width === '0px') continue;
    const colour = style.getPropertyValue(`border-${side}-color`);
    if (!NOTHING.has(colour)) result += `${result ? ';' : ''}${side}:${width} ${line} ${colour}`;
  }
  return result;
}

const FILL = ['background-color', 'box-shadow', 'outline-style', 'backdrop-filter'];
const IMAGE = ['background-image', 'background-position', 'background-size', 'background-repeat', 'background-clip'];
const SHAPE = [
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'border-image-source',
  'z-index',
  'position',
];

const outline = (style: CSSStyleDeclaration) =>
  style.outlineStyle === 'none' ? '' : `${style.outlineWidth} ${style.outlineColor} ${style.outlineOffset}`;

/** What can be pressed also says its pointer. */
const PRESSED = 'a, button, input, select, textarea, label, summary, [tabindex], [data-opens]';

/** A box's paint; '' for one that paints nothing, which a wrapper is. */
export function paintOf(el: Element, style: CSSStyleDeclaration): string {
  const image = style.backgroundImage === 'none' ? '' : said(style, IMAGE);
  const painted = [said(style, FILL), image, borders(style), outline(style)].filter(Boolean);
  const pointer = el.matches(PRESSED) ? `cursor:${style.cursor}` : '';
  if (painted.length === 0) return pointer;
  return [...painted, said(style, SHAPE), pointer].filter(Boolean).join(';');
}

const TEXT = [
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'font-feature-settings',
  'text-transform',
  'text-shadow',
  'text-overflow',
  '-webkit-text-fill-color',
  '-webkit-text-stroke-width',
];

export const textStyle = (style: CSSStyleDeclaration): string => said(style, TEXT);

const PSEUDO = [
  ...TEXT,
  ...FILL,
  ...IMAGE,
  ...SHAPE,
  'content',
  'display',
  'width',
  'height',
  'top',
  'right',
  'bottom',
  'left',
  'margin',
  'padding',
  'opacity',
  'transform',
  'visibility',
  'mask-image',
];

/** The boxes a style adds with `::before`, `::after` and a list's marker. */
export function pseudoOf(el: Element, style: CSSStyleDeclaration, generated: boolean): string[] {
  const out: string[] = [];
  if (generated) {
    for (const which of ['::before', '::after']) {
      const style = getComputedStyle(el, which);
      const content = style.content;
      if (content === 'none' || content === 'normal' || style.display === 'none') continue;
      out.push(`q${which} ${said(style, PSEUDO)};${borders(style)};${outline(style)}`);
    }
  }
  if (style.display === 'list-item' && style.listStyleType !== 'none') {
    const marker = getComputedStyle(el, '::marker');
    out.push(`q::marker ${style.listStyleType} ${style.listStylePosition} ${marker.color} ${marker.content}`);
  }
  return out;
}
