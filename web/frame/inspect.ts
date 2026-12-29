/* Inspect, inside the frame: which part is under the pointer or was pressed, the parts there are,
   and how one of them is drawn, its values named by the tokens that give them. */
import { anchorFor, finder } from './address.js';
import { copyOf } from './marks.js';
import { colour } from './measure.js';
import { namedRows, namer, type Kind, type Named } from './inspect-names.js';
import { PARTS_MAX, type Group, type PartDetail, type PartRef, type PartRow, type Pointed } from './parts-protocol.js';
import { anchorKey, type LoadPayload } from './protocol.js';

const refOf = (el: Element, screenPath: string): PartRef => ({
  ...anchorFor(el, screenPath),
  copy: copyOf(el, screenPath),
});

export function pointedAt(screenPath: string, target: Element): Pointed | null {
  const el = target.closest('[data-id]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { ...refOf(el, screenPath), rect: { x: r.left, y: r.top, w: r.width, h: r.height } };
}

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/** The first copy of every part on screen. */
export function partsShown(screenPath: string): PartRef[] {
  const out = new Map<string, PartRef>();
  for (const el of document.body.querySelectorAll('[data-id]')) {
    const anchor = anchorFor(el, screenPath);
    const key = anchorKey(anchor);
    if (!out.has(key) && visible(el)) out.set(key, { ...anchor, copy: 0 });
    if (out.size === PARTS_MAX) break;
  }
  return [...out.values()];
}

export const elementOf = (screenPath: string, part: PartRef) =>
  finder(document.body, screenPath)(part).filter(visible)[part.copy];

const spaced = (value: string) => value.replace(/(\d)px/g, '$1 px');
const cut = (text: string, at = 120) => (text.length > at ? `${text.slice(0, at - 1)}…` : text);
const row = (group: Group, label: string, value: string, more: Partial<PartRow> = {}): PartRow => ({
  group,
  label,
  value: cut(value, 300),
  token: null,
  swatch: null,
  loose: false,
  ...more,
});

/** A row for one value of one kind; `said` is how it is read. */
function valued(
  named: Named,
  kind: Kind,
  value: string,
  at: { group: Group; label: string; said?: string; from: Parameters<Named>[2] },
) {
  return row(at.group, at.label, at.said ?? spaced(value), named(kind, value, at.from));
}

function coloured(named: Named, value: string, group: Group, label: string, from: Parameters<Named>[2]): PartRow {
  const said = colour(value) ?? 'none';
  const swatch = /^#[0-9a-f]{6}/.exec(said)?.[0] ?? null;
  return { ...valued(named, group === 'Text' ? 'ink' : 'colour', value, { group, label, said, from }), swatch };
}

/** The words the element itself holds, not those of the parts in it. */
const ownText = (el: Element) =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
    ? el.value || el.placeholder
    : [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join(' ')
        .trim();

function textRows(el: Element, s: CSSStyleDeclaration, named: Named): PartRow[] {
  if (!ownText(el)) return [];
  const family = s.fontFamily.split(',')[0]?.replace(/["']/g, '') ?? s.fontFamily;
  const at = (label: string, property: string) => ({ group: 'Text' as const, label, from: { el, property } });
  const line = s.lineHeight === 'normal' ? [] : [valued(named, 'line', s.lineHeight, at('Line height', 'line-height'))];
  return [
    valued(named, 'family', s.fontFamily, { ...at('Font', 'font-family'), said: family }),
    valued(named, 'size', s.fontSize, at('Size', 'font-size')),
    valued(named, 'weight', s.fontWeight, at('Weight', 'font-weight')),
    ...line,
    coloured(named, s.color, 'Text', 'Colour', { el, property: 'color' }),
  ];
}

/** The sides as CSS writes them shortest. */
function shortest(sides: string[]): string[] {
  const [top = '0px', right = top, bottom = top, left = right] = sides;
  if (right !== left) return [top, right, bottom, left];
  if (top !== bottom) return [top, right, bottom];
  return top === right ? [top] : [top, right];
}

const EDGES = ['top', 'right', 'bottom', 'left'];

/** Padding, margin or gap: each length named by the token written for it, and loose when one has
    none. `properties` are the longhands of the sides, in the same order. */
function spacing(
  named: Named,
  label: string,
  el: Element,
  sides: (readonly [property: string, value: string])[],
): PartRow[] {
  if (sides.every(([, v]) => v === '0px')) return [];
  const found = sides.map(([property, value]) => ({
    value,
    ...(value === '0px' ? { token: '0', loose: false } : named('space', value, { el, property })),
  }));
  // Sides are written once where they are equal and written alike.
  const short = shortest(found.map((f) => `${f.value}|${f.token ?? ''}`)).map((key) => key.split('|'));
  const all = found.every((f) => f.token !== null);
  return [
    row('Spacing', label, spaced(shortest(found.map((f) => f.value)).join(' ')), {
      token: all ? short.map(([, token]) => token).join(' ') : null,
      loose: found.some((f) => f.loose),
    }),
  ];
}

function spacingRows(el: Element, s: CSSStyleDeclaration, named: Named): PartRow[] {
  const box = (name: string) =>
    EDGES.map((edge) => [`${name}-${edge}`, s.getPropertyValue(`${name}-${edge}`)] as const);
  const gaps = /flex|grid/.test(s.display) && s.rowGap !== 'normal';
  return [
    ...spacing(named, 'Padding', el, box('padding')),
    ...spacing(named, 'Margin', el, box('margin')),
    ...(gaps
      ? spacing(named, 'Gap', el, [
          ['row-gap', s.rowGap],
          ['column-gap', s.columnGap],
        ])
      : []),
  ];
}

function borderRows(el: Element, s: CSSStyleDeclaration, named: Named): PartRow[] {
  if (s.borderTopStyle === 'none' || s.borderTopWidth === '0px') return [];
  const line = coloured(named, s.borderTopColor, 'Look', 'Border', { el, property: 'border-top-color' });
  const width = named('border', s.borderTopWidth, { el, property: 'border-top-width' });
  const token = line.token && [width.token, line.token].filter(Boolean).join(' ');
  return [{ ...line, value: `${spaced(s.borderTopWidth)} ${line.value}`, token }];
}

function lookRows(el: Element, s: CSSStyleDeclaration, named: Named): PartRow[] {
  const at = (label: string, property: string) => ({ group: 'Look' as const, label, from: { el, property } });
  return [
    ...(colour(s.backgroundColor)
      ? [coloured(named, s.backgroundColor, 'Look', 'Background', { el, property: 'background-color' })]
      : []),
    ...borderRows(el, s, named),
    ...(s.borderTopLeftRadius === '0px'
      ? []
      : [valued(named, 'radius', s.borderTopLeftRadius, at('Radius', 'border-top-left-radius'))]),
    ...(s.boxShadow === 'none' ? [] : [valued(named, 'shadow', s.boxShadow, at('Shadow', 'box-shadow'))]),
  ];
}

/** What a text longer than this one would do here. */
function longer(el: Element, s: CSSStyleDeclaration): string {
  if (el instanceof HTMLInputElement) return 'scrolls inside the field';
  if (s.whiteSpace !== 'nowrap' && s.whiteSpace !== 'pre') return 'wraps onto another line';
  if (s.textOverflow === 'ellipsis') return 'is cut with an ellipsis';
  return s.overflowX === 'visible' ? 'overflows its box' : 'is cut off';
}

function contentRows(el: Element, s: CSSStyleDeclaration): PartRow[] {
  const text = ownText(el);
  if (!text) return [];
  return [row('Content', 'Text', cut(text)), row('Content', 'Longer text', longer(el, s))];
}

const STATES = [
  { label: 'Hover', pseudo: /:hover/g },
  { label: 'Focus', pseudo: /:focus(-visible|-within)?/g },
  { label: 'Disabled', pseudo: /:disabled/g },
];

const CHANGED = [
  'background-color',
  'background',
  'color',
  'border-color',
  'outline',
  'box-shadow',
  'opacity',
  'text-decoration',
  'transform',
];

/** Every style rule in force at this width. */
export function rulesOf(list: CSSRuleList): CSSStyleRule[] {
  return [...list].flatMap((rule) => {
    if (rule instanceof CSSStyleRule) return [rule];
    if (rule instanceof CSSMediaRule && !window.matchMedia(rule.conditionText).matches) return [];
    return rule instanceof CSSGroupingRule ? rulesOf(rule.cssRules) : [];
  });
}

export function appliesIn(el: Element, selector: string, pseudo: RegExp): boolean {
  return selector.split(',').some((part) => {
    if (part.search(pseudo) < 0) return false;
    const base = part.replace(pseudo, '').trim();
    try {
      return el.matches(base === '' || /[>+~]$/.test(base) ? `${base} *` : base);
    } catch {
      return false;
    }
  });
}

/** What the design's own style says changes in a state, the last rule winning. */
function behaviourRows(el: Element, rules: CSSStyleRule[], named: Named, probe: HTMLElement): PartRow[] {
  const states = STATES.flatMap(({ label, pseudo }): PartRow[] => {
    const declared = new Map<string, string>();
    for (const rule of rules) {
      if (!appliesIn(el, rule.selectorText, pseudo)) continue;
      for (const property of CHANGED) {
        const value = rule.style.getPropertyValue(property);
        if (value) declared.set(property, value);
      }
    }
    const property = CHANGED.find((p) => declared.has(p));
    if (property === undefined) return [];
    const value = declared.get(property) as string;
    probe.style.cssText = '';
    probe.style.color = value;
    if (probe.style.color === '') return [row('Behaviour', label, `${property} ${value}`)];
    return [coloured(named, getComputedStyle(probe).color, 'Behaviour', label, { said: value })];
  });
  const { animationName } = getComputedStyle(el);
  // The viewer says where it leads (InspectPanel.tsx).
  const press = el.closest('[data-press]')?.getAttribute('data-press');
  return [
    ...(press ? [row('Behaviour', 'Press', press)] : []),
    ...(animationName === 'none' ? [] : [row('Behaviour', 'Motion', animationName)]),
    ...states,
  ];
}

/** The pointer is over what was pressed, which may draw it in its hover style: a copy beside it,
    there only while it is read, is not under the pointer. */
export function atRest<T>(el: Element, read: (style: CSSStyleDeclaration, at: Element) => T): T {
  if (!el.matches(':hover')) return read(getComputedStyle(el), el);
  const copy = el.cloneNode(true) as Element;
  el.after(copy);
  try {
    return read(getComputedStyle(copy), copy);
  } finally {
    copy.remove();
  }
}

const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;

function sidesOf(s: CSSStyleDeclaration) {
  const read = (property: (side: (typeof SIDES)[number]) => string) =>
    SIDES.map((side) => Number.parseFloat(property(side)) || 0);
  return {
    margin: read((side) => s[`margin${side}`]),
    border: read((side) => s[`border${side}Width`]),
    padding: read((side) => s[`padding${side}`]),
  };
}

/** A transform or a zoom draws the part at another size than its styles count in. */
function zoomOf(el: Element, width: number): number {
  const own = el instanceof HTMLElement ? el.offsetWidth : 0;
  const zoom = own > 0 ? width / own : 1;
  // `offsetWidth` is rounded to a whole pixel.
  return Math.abs(zoom - 1) * own > 1 ? zoom : 1;
}

function pathOf(el: Element, screenPath: string): PartRef[] {
  const out: PartRef[] = [];
  for (let at = el.parentElement?.closest('[data-id]'); at; at = at.parentElement?.closest('[data-id]'))
    out.unshift(refOf(at, screenPath));
  return out.slice(-40);
}

/** Every style rule of the page; a component's own style is attached apart from it (scoped.ts). */
export const pageRules = () =>
  [...document.styleSheets, ...document.adoptedStyleSheets].flatMap((sheet) => rulesOf(sheet.cssRules));

export function detailOf(payload: LoadPayload, part: PartRef): PartDetail | null {
  const el = elementOf(payload.screenPath, part);
  if (!el) return null;
  const probe = document.createElement('span');
  const rules = pageRules();
  document.body.append(probe);
  try {
    const { drawn, sides } = atRest(el, (s, at) => ({
      drawn: namedRows(payload, probe, (named) => [
        ...textRows(at, s, named),
        ...spacingRows(at, s, named),
        ...lookRows(at, s, named),
        ...contentRows(el, s),
      ]),
      sides: sidesOf(s),
    }));
    // A state's declared value says its own token, so nothing is asked of the page for these.
    const declared = namer(payload, probe, () => undefined);
    const { width, height } = el.getBoundingClientRect();
    return {
      ...part,
      width: Math.round(width),
      height: Math.round(height),
      box: { ...sides, zoom: zoomOf(el, width) },
      path: pathOf(el, payload.screenPath),
      rows: [...drawn, ...behaviourRows(el, rules, declared, probe)],
    };
  } finally {
    probe.remove();
  }
}
