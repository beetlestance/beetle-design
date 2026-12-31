/* Pictures and controls (seen.ts). */

const short = (text: string) => text.replace(/\s+/g, ' ').trim();

/* What a drawing is drawn from. */
const GEOMETRY = [
  'd',
  'points',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'viewBox',
  'preserveAspectRatio',
  'offset',
  'gradientTransform',
  'gradientUnits',
];
const PAINT = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'opacity',
  'fill-opacity',
  'stop-color',
  'transform',
  'display',
  'visibility',
];

const REFERENCE = /(?:url\(["']?#|^#)([^"')]+)/;

/* What an element of a drawing does to itself and all inside it beyond how it is painted, each with
   what it says when it does nothing. */
const EFFECTS = [
  ['filter', 'none'],
  ['clip-path', 'none'],
  ['mask-image', 'none'],
  ['mix-blend-mode', 'normal'],
  ['isolation', 'auto'],
  ['translate', 'none'],
  ['rotate', 'none'],
  ['scale', 'none'],
  ['offset-path', 'none'],
  ['backdrop-filter', 'none'],
  ['zoom', '1'],
] as const;

function effectsOf(style: CSSStyleDeclaration): string[] {
  const found = [];
  for (const [name, none] of EFFECTS) {
    const value = style.getPropertyValue(name);
    if (value && value !== none) found.push(`${name}:${value}`);
  }
  return found;
}

/** A `<g>` that does nothing of its own: what it hands on, its insides say themselves. One that is
    hidden, moved, faded, filtered, clipped, masked or blended counts, as it is not so for them. */
function bare(el: Element, style: CSSStyleDeclaration): boolean {
  const still = style.display !== 'none' && style.transform === 'none' && style.opacity === '1';
  return still && !el.hasAttribute('transform') && effectsOf(style).length === 0;
}

/** The elements a drawing's element holds, a bare group's in its place. */
function childrenOf(el: Element, depth: number): string {
  let result = '';
  for (const child of el.children) {
    const style = getComputedStyle(child);
    result += child.localName === 'g' && bare(child, style) ? childrenOf(child, depth) : shape(child, depth, style);
  }
  return result;
}

/** What an element of a drawing is drawn from. The drawing itself (depth 0) is as large as the
    stylesheet leaves it, whatever size its markup names. */
function geometryOf(el: Element, depth: number, style: CSSStyleDeclaration): string[] {
  const found = [];
  for (const name of GEOMETRY)
    if (depth === 0 && (name === 'width' || name === 'height')) found.push(`${name}=${style[name]}`);
    else if (el.hasAttribute(name)) found.push(`${name}=${el.getAttribute(name) ?? ''}`);
  return found;
}

/** A drawing's insides. Another element it names by id is read in its place: ids are the markup's. */
function shape(el: Element, depth: number, style = getComputedStyle(el)): string {
  const geometry = geometryOf(el, depth, style);
  const paint = PAINT.map((name) => style.getPropertyValue(name));
  const effects = effectsOf(style);
  const href = el.getAttribute('href') ?? el.getAttribute('xlink:href') ?? '';
  const named = [...paint, ...effects.map((effect) => effect.slice(effect.indexOf(':') + 1)), href].flatMap((value) => {
    const id = REFERENCE.exec(value)?.[1];
    const target = id && depth < 4 ? document.getElementById(id) : null;
    return target ? [shape(target, depth + 1)] : [];
  });
  const inside = el.children.length ? childrenOf(el, depth + 1) : short(el.textContent);
  const drawn = [...paint, ...effects].map((value) => value.replace(/url\([^)]*\)/g, 'url'));
  return `<${el.localName} ${geometry.join(' ')} ${drawn.join('|')} ${named.join('')}>${inside}</>`;
}

const fieldOf = (el: HTMLInputElement) => {
  const checked = el.type === 'checkbox' || el.type === 'radio' ? `${el.checked} ${el.indeterminate}` : '';
  const hint = el.placeholder ? getComputedStyle(el, '::placeholder').color : '';
  return `${el.type} ${el.value} ${checked} ${el.placeholder} ${hint}`;
};

function controlOf(el: Element): string | undefined {
  if (el instanceof HTMLInputElement) return fieldOf(el);
  if (el instanceof HTMLTextAreaElement) return `area ${el.value} ${el.placeholder}`;
  if (el instanceof HTMLSelectElement) return `select ${[...el.selectedOptions].map((o) => o.text).join()}`;
  if (el instanceof HTMLProgressElement || el instanceof HTMLMeterElement) return `gauge ${el.value}/${el.max}`;
  return undefined;
}

/** A picture or a control's own drawing; undefined for any other element. */
export function pictureOf(el: Element, style: CSSStyleDeclaration): string | undefined {
  if (el.localName === 'svg') return shape(el, 0, style);
  if (el instanceof HTMLImageElement)
    return `img ${el.currentSrc || el.src} ${style.objectFit} ${style.objectPosition}`;
  if (el.localName === 'video' || el.localName === 'canvas' || el.localName === 'hr') return el.localName;
  const control = controlOf(el);
  if (control === undefined) return undefined;
  const { color, fontFamily, fontSize, fontWeight, accentColor, appearance, textAlign } = style;
  const set = [color, fontFamily, fontSize, fontWeight, accentColor, appearance, textAlign].join(' ');
  return `${control} ${set} ${(el as HTMLInputElement).disabled}`;
}
