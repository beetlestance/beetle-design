/* Inspect, inside the frame: which part is under the pointer or was pressed, the parts there are,
   and how one of them is drawn, its values named by the tokens that give them. */
import { anchorFor, finder } from './address.js';
import { resolved } from './checks/tokens.js';
import { copyOf } from './marks.js';
import { colour } from './measure.js';
import { namedOn, namedUp } from './named-here.js';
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

/** Which token names say what a property is, and the property the token is tried as. */
const KINDS = {
  colour: [/^colou?r/, 'color'],
  ink: [/^colou?r/, 'color'],
  family: [/font/, 'font-family'],
  size: [/font|text|size/, 'font-size'],
  weight: [/weight|font/, 'font-weight'],
  line: [/line|leading/, 'line-height'],
  space: [/spac|pad|gap/, 'padding-top'],
  radius: [/radius|round/, 'border-top-left-radius'],
  border: [/border/, 'border-top-width'],
  shadow: [/shadow|elevation/, 'box-shadow'],
} as const;
type Kind = keyof typeof KINDS;

/** The token that gives a computed value, and whether the design has any for that kind. */
type Named = (kind: Kind, value: string) => { token: string | null; some: boolean };

/** Kinds an element takes from the ones around it. */
const HANDED_DOWN: readonly Kind[] = ['ink', 'family', 'size', 'weight', 'line'];

interface Written {
  own: ReadonlySet<string>;
  up: ReadonlySet<string>;
}

/** Tokens as the browser computes them, through an element that takes each as a style. Where several
    give one value, the one the style names. */
function namer({ tokens, skin }: LoadPayload, probe: HTMLElement, written: Written): Named {
  const all = resolved({ ...tokens.all, ...tokens.skins[skin] }).map(
    ([name, value]) => [name.replaceAll('.', '-'), value] as const,
  );
  const known = new Map<Kind, { of: Map<string, string>; said: Map<string, string> }>();
  const computed = (kind: Kind) => {
    const [names, property] = KINDS[kind];
    const of = new Map<string, string>();
    const said = new Map<string, string>();
    for (const [name, value] of all) {
      if (!CSS.supports(property, value)) continue;
      probe.style.cssText = 'border-style: solid';
      probe.style.setProperty(property, value);
      said.set(name, getComputedStyle(probe).getPropertyValue(property));
      if (names.test(name.replaceAll('-', '.')) && !of.has(said.get(name) as string))
        of.set(said.get(name) as string, name);
    }
    return { of, said };
  };
  return (kind, value) => {
    const found = known.get(kind) ?? computed(kind);
    known.set(kind, found);
    const names = HANDED_DOWN.includes(kind) ? written.up : written.own;
    const own = [...names].find((name) => found.said.get(name) === value);
    return { token: own ?? found.of.get(value) ?? null, some: found.of.size > 0 };
  };
}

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
function valued(named: Named, kind: Kind, value: string, at: { group: Group; label: string; said?: string }) {
  const { token, some } = named(kind, value);
  return row(at.group, at.label, at.said ?? spaced(value), { token, loose: some && token === null });
}

function coloured(named: Named, value: string, group: Group, label: string): PartRow {
  const said = colour(value) ?? 'none';
  const swatch = /^#[0-9a-f]{6}/.exec(said)?.[0] ?? null;
  return { ...valued(named, group === 'Text' ? 'ink' : 'colour', value, { group, label, said }), swatch };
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
  const line =
    s.lineHeight === 'normal' ? [] : [valued(named, 'line', s.lineHeight, { group: 'Text', label: 'Line height' })];
  return [
    valued(named, 'family', s.fontFamily, { group: 'Text', label: 'Font', said: family }),
    valued(named, 'size', s.fontSize, { group: 'Text', label: 'Size' }),
    valued(named, 'weight', s.fontWeight, { group: 'Text', label: 'Weight' }),
    ...line,
    coloured(named, s.color, 'Text', 'Colour'),
  ];
}

/** The sides as CSS writes them shortest. */
function shortest(sides: string[]): string[] {
  const [top = '0px', right = top, bottom = top, left = right] = sides;
  if (right !== left) return [top, right, bottom, left];
  if (top !== bottom) return [top, right, bottom];
  return top === right ? [top] : [top, right];
}

/** Padding or margin: each length named by its token, and loose when one has none. */
function spacing(named: Named, label: string, sides: string[]): PartRow[] {
  if (sides.every((v) => v === '0px')) return [];
  const values = shortest(sides);
  const found = values.map((v) => (v === '0px' ? { token: '0', some: true } : named('space', v)));
  const all = found.every((f) => f.token !== null);
  return [
    row('Spacing', label, spaced(values.join(' ')), {
      token: all ? found.map((f) => f.token).join(' ') : null,
      loose: !all && found.some((f) => f.some),
    }),
  ];
}

function spacingRows(s: CSSStyleDeclaration, named: Named): PartRow[] {
  const gap = /flex|grid/.test(s.display) && s.rowGap !== 'normal' ? [s.rowGap, s.columnGap] : ['0px'];
  return [
    ...spacing(named, 'Padding', [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft]),
    ...spacing(named, 'Margin', [s.marginTop, s.marginRight, s.marginBottom, s.marginLeft]),
    ...spacing(named, 'Gap', gap),
  ];
}

function borderRows(s: CSSStyleDeclaration, named: Named): PartRow[] {
  if (s.borderTopStyle === 'none' || s.borderTopWidth === '0px') return [];
  const line = coloured(named, s.borderTopColor, 'Look', 'Border');
  const width = named('border', s.borderTopWidth);
  const token = line.token && [width.token, line.token].filter(Boolean).join(' ');
  return [{ ...line, value: `${spaced(s.borderTopWidth)} ${line.value}`, token }];
}

function lookRows(s: CSSStyleDeclaration, named: Named): PartRow[] {
  const at = (label: string) => ({ group: 'Look' as const, label });
  return [
    ...(colour(s.backgroundColor) ? [coloured(named, s.backgroundColor, 'Look', 'Background')] : []),
    ...borderRows(s, named),
    ...(s.borderTopLeftRadius === '0px' ? [] : [valued(named, 'radius', s.borderTopLeftRadius, at('Radius'))]),
    ...(s.boxShadow === 'none' ? [] : [valued(named, 'shadow', s.boxShadow, at('Shadow'))]),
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
    return [coloured(named, getComputedStyle(probe).color, 'Behaviour', label)];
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
export function atRest<T>(el: Element, read: (style: CSSStyleDeclaration) => T): T {
  if (!el.matches(':hover')) return read(getComputedStyle(el));
  const copy = el.cloneNode(true) as Element;
  el.after(copy);
  try {
    return read(getComputedStyle(copy));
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
    const named = namer(payload, probe, { own: namedOn(el, rules), up: namedUp(el, rules) });
    const { drawn, sides } = atRest(el, (s) => ({
      drawn: [...textRows(el, s, named), ...spacingRows(s, named), ...lookRows(s, named), ...contentRows(el, s)],
      sides: sidesOf(s),
    }));
    const { width, height } = el.getBoundingClientRect();
    return {
      ...part,
      width: Math.round(width),
      height: Math.round(height),
      box: { ...sides, zoom: zoomOf(el, width) },
      path: pathOf(el, payload.screenPath),
      rows: [...drawn, ...behaviourRows(el, rules, named, probe)],
    };
  } finally {
    probe.remove();
  }
}
