/* The attributes a component may fill per use, from the content or from a property of its use
   (`data-attr-<name>`), and the marks a state sets (`data-mark-<name>`). Both are closed: no event
   handler, `style`, `class`, `src` or anything else is reachable through them. */
import { isPressName } from './links.js';

export const ATTR_PREFIX = 'data-attr-';
export const MARK_PREFIX = 'data-mark-';

/** A component is placed by its own element, `<ui-card>`. */
export const USE_PREFIX = 'ui-';

/** The component an element places; undefined for one that places none. */
export const usedBy = (tag: string): string | undefined =>
  tag.startsWith(USE_PREFIX) ? tag.slice(USE_PREFIX.length) : undefined;

/** A content key an element shows as its text. */
export const TEXT_ATTR = 'data-text';

/** What was pressed, on a plain element; a use says it with `press`. */
export const PRESS_ATTR = 'data-press';

/** Inside a component's template, `data-kind="back edit"` puts an element on the page only for a
    use whose `kind` is one of them. */
export const KIND_ATTR = 'data-kind';

/** Whether an element saying `only` in `data-kind` is drawn for a use of this `kind`; one that says
    nothing always is, and a use without a kind draws only those. */
export const drawnForKind = (only: string | null | undefined, kind: string | null | undefined): boolean =>
  only === null || only === undefined || (!!kind && only.split(/\s+/).includes(kind));

/** `data-attr-title="prop:label"` reads the use's `label`; without it, a content key. */
export const PROP_PREFIX = 'prop:';

const NAMED = [
  ...'role title alt placeholder value type disabled checked selected open tabindex for href'.split(' '),
  ...'name readonly maxlength'.split(' '),
  PRESS_ATTR,
];

/** `data-` names that are not free to fill: what was pressed is filled by name, and the rest the
    runtime or the viewer reads from a design's markup as written. */
const KEPT_DATA = /^data-(press|text|kind|style|piece|sheet)$/;

const isDataFill = (name: string) => name.startsWith('data-') && !KEPT_DATA.test(name) && isMarkName(name.slice(5));

export const isFillable = (name: string) => /^aria-[a-z]+$/.test(name) || NAMED.includes(name) || isDataFill(name);

/** A property of a use that `data-attr-<name>` on it may fill: any but what reads content, what
    decides which elements are drawn and which slot it goes into. */
export const isFedProperty = (name: string) =>
  !['name', 'data', 'kind', 'slot', 'data-id', PRESS_ATTR].includes(name) && !/^data-(attr|bd|prop)(-|$)/.test(name);

/** Attributes that are on by being there. */
export const isBooleanAttribute = (name: string) =>
  ['disabled', 'checked', 'selected', 'open', 'readonly'].includes(name);

/** Attributes that say nothing when given no value, so an empty one takes them off. */
export const emptyRemoves = (name: string) => name === 'maxlength' || name === PRESS_ATTR;

/** Attributes whose value has a grammar of its own. */
export const isCheckedFill = (name: string) => emptyRemoves(name) || name === 'href';

const GRAMMAR: Record<string, [ok: (value: string) => boolean, wanted: string]> = {
  'data-press': [isPressName, "a press's name such as open-project"],
  maxlength: [(v) => /^\d{1,9}$/.test(v), 'a whole number'],
};

/** Why a value may not be written into this attribute; undefined when it may. */
export function fillValueProblem(name: string, value: string): string | undefined {
  if (name === 'href') return isScriptUrl(value) ? 'gives a script URL' : undefined;
  const rule = Object.hasOwn(GRAMMAR, name) ? GRAMMAR[name] : undefined;
  return rule && !rule[0](value) ? `gives "${value.slice(0, 60)}", which is not ${rule[1]}` : undefined;
}

const TEXT =
  'title alt placeholder value aria-label aria-description aria-valuetext aria-roledescription aria-placeholder';

/** The content key an attribute reads for people to read, which counts as content; else undefined. */
export function textKeyOf(attribute: string, value: string): string | undefined {
  if (!attribute.startsWith(ATTR_PREFIX) || value.startsWith(PROP_PREFIX)) return undefined;
  return TEXT.split(' ').includes(attribute.slice(ATTR_PREFIX.length)) ? value : undefined;
}

/** Any content key an attribute reads. */
export const fillKeyOf = (attribute: string, value: string) =>
  attribute.startsWith(ATTR_PREFIX) && !value.startsWith(PROP_PREFIX) ? value : undefined;

/** Names the runtime already gives a meaning to as `data-<name>`. */
const TAKEN = /^(id|text|v|each|when|press|open|tone|bd|bd-.*|prop-.*|bind-.*|attr-.*|mark-.*)$/;

export const isMarkName = (name: string) => /^[a-z][a-z0-9-]{0,39}$/.test(name) && !TAKEN.test(name);

/** A URL that runs script; browsers ignore whitespace and control characters in the scheme. */
export const isScriptUrl = (value: string) =>
  /^(javascript|vbscript|data):/i.test([...value].filter((c) => c > ' ').join('')) &&
  !/^data:image\//i.test(value.trim());

/** Sample measures a page is drawn with: `data-vars="card.size"` names an object of the content whose
    numbers become the element's custom properties, `{ "width": 320 }` as `--width: 320`. */
export const VARS_ATTR = 'data-vars';

const VAR_NAME = /^[a-z][a-z0-9-]{0,39}$/;

/** The properties and their values; undefined for what is not an object of names to numbers. */
export function varsOf(value: unknown): [property: string, value: string][] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const entries = Object.entries(value);
  if (!entries.every(([name, n]) => VAR_NAME.test(name) && Number.isFinite(n))) return undefined;
  return entries.map(([name, n]) => [`--${name}`, String(n)]);
}

/** Elements that draw nothing of their own, so nobody can point at one. Saving gives them no
    `data-id`. */
export const UNPOINTED_TAGS: ReadonlySet<string> = new Set(['style', 'slot']);

/** A page or component written for the format before 0.97.0, which placed and filled components with
    elements of its own. Nothing of it can be drawn or saved. */
export const inEarlierFormat = ({ path, text }: { path: string; text: string }): boolean =>
  path.endsWith('.html') && /<bd-(?:use|slot|part)\b/.test(text);

export const EARLIER_FORMAT =
  'This design is in the format before 0.97.0. The new one is described at https://www.beetlestance.com/design/docs/guides/connect-agent/';
