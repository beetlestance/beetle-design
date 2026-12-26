/* Pictures and controls, and what a reader who does not see them is told (seen.ts). */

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

/** A drawing's insides. Another element it names by id is read in its place: ids are the markup's. */
function shape(el: Element, depth: number): string {
  const style = getComputedStyle(el);
  const geometry = GEOMETRY.flatMap((name) =>
    el.hasAttribute(name) ? [`${name}=${el.getAttribute(name) ?? ''}`] : [],
  );
  const paint = PAINT.map((name) => style.getPropertyValue(name));
  const named = [...paint, el.getAttribute('href') ?? el.getAttribute('xlink:href') ?? ''].flatMap((value) => {
    const id = REFERENCE.exec(value)?.[1];
    const target = id && depth < 4 ? document.getElementById(id) : null;
    return target ? [shape(target, depth + 1)] : [];
  });
  const inside =
    el.children.length > 0 ? [...el.children].map((c) => shape(c, depth + 1)).join('') : short(el.textContent);
  const drawn = paint.map((value) => value.replace(/url\([^)]*\)/g, 'url'));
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
  if (el.localName === 'svg') return shape(el, 0);
  const fit = `${style.objectFit} ${style.objectPosition}`;
  if (el instanceof HTMLImageElement) return `img ${el.currentSrc || el.src} ${fit}`;
  if (el.localName === 'video' || el.localName === 'canvas' || el.localName === 'hr') return el.localName;
  const control = controlOf(el);
  if (control === undefined) return undefined;
  const { color, fontFamily, fontSize, fontWeight, accentColor, appearance, textAlign } = style;
  const set = [color, fontFamily, fontSize, fontWeight, accentColor, appearance, textAlign].join(' ');
  return `${control} ${set} ${(el as HTMLInputElement).disabled}`;
}

/* Attributes whose value is another element's id: what that element says is what counts. */
const POINTS = [
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
  'aria-owns',
  'aria-activedescendant',
  'aria-errormessage',
  'aria-details',
  'aria-flowto',
];
const PLAIN = [
  'role',
  'title',
  'alt',
  'href',
  'type',
  'name',
  'placeholder',
  'tabindex',
  'disabled',
  'readonly',
  'required',
  'data-opens',
];
const CONTROLS = new Set(['a', 'button', 'input', 'select', 'textarea', 'label', 'summary', 'dialog']);

const pointed = (ids: string) =>
  ids
    .split(/\s+/)
    .map((id) => short(document.getElementById(id)?.textContent ?? ''))
    .join('|');

/** Roles, names and states, and what can be operated; undefined for an element with none. */
export function semanticsOf(el: Element): string | undefined {
  const told = [...el.attributes]
    .map((a) => a.name)
    .filter((name) => name.startsWith('aria-') || PLAIN.includes(name))
    .sort()
    .map((name) => {
      const value = el.getAttribute(name) ?? '';
      return `${name}=${POINTS.includes(name) ? pointed(value) : value}`;
    });
  if (told.length === 0 && !CONTROLS.has(el.localName)) return undefined;
  return `${el.localName} ${told.join(' ')}`;
}
