/* The attributes a component may fill per use, from the content or from a property of its use
   (`data-attr-<name>`), and the marks a state sets (`data-mark-<name>`). Both are closed: no event
   handler, `style`, `class`, `src` or anything else is reachable through them. */
import { BACK, isMotionName, targetOf } from './links.js';

export const ATTR_PREFIX = 'data-attr-';
export const MARK_PREFIX = 'data-mark-';

/** Inside a component's template, `data-kind="back edit"` puts an element on the page only for a
    use whose `kind` is one of them. */
export const KIND_ATTR = 'data-kind';

/** Whether an element saying `only` in `data-kind` is drawn for a use of this `kind`; one that says
    nothing always is, and a use without a kind draws only those. */
export const drawnForKind = (only: string | null | undefined, kind: string | null | undefined): boolean =>
  only === null || only === undefined || (!!kind && only.split(/\s+/).includes(kind));

/** `data-attr-title="prop:label"` reads the use's `label`; without it, a content key. */
export const PROP_PREFIX = 'prop:';

/** Where a press goes, how it moves and what it opens: filled by name, each with its own grammar. */
const PRESSES = ['data-go', 'data-move', 'data-opens'];

const NAMED = [
  ...'role title alt placeholder value type disabled checked selected open tabindex for href'.split(' '),
  ...'name readonly maxlength'.split(' '),
  ...PRESSES,
];

/** `data-` names that are not free to fill: what a press does is filled by name (`PRESSES`), and the
    rest the runtime or the viewer reads from a design's markup as written. */
const KEPT_DATA = /^data-(go|move|opens|kind|style|piece|sheet)$/;

const isDataFill = (name: string) => name.startsWith('data-') && !KEPT_DATA.test(name) && isMarkName(name.slice(5));

export const isFillable = (name: string) => /^aria-[a-z]+$/.test(name) || NAMED.includes(name) || isDataFill(name);

/** A property of a `bd-use` that `data-attr-<name>` on it may fill: any but what decides which
    component is placed, what it reads, and where a press goes. */
export const isFedProperty = (name: string) =>
  !['name', 'data', 'kind', 'data-id', ...PRESSES].includes(name) && !/^data-(attr|bd|prop)(-|$)/.test(name);

/** Attributes that are on by being there. */
export const isBooleanAttribute = (name: string) =>
  ['disabled', 'checked', 'selected', 'open', 'readonly'].includes(name);

/** Attributes that say nothing when given no value, so an empty one takes them off. */
export const emptyRemoves = (name: string) => name === 'maxlength' || PRESSES.includes(name);

/** Attributes whose value has a grammar of its own. */
export const isCheckedFill = (name: string) => emptyRemoves(name) || name === 'href';

const GRAMMAR: Record<string, [ok: (value: string) => boolean, wanted: string]> = {
  'data-go': [(v) => v === BACK || targetOf(v) !== undefined, 'a screen, screen.state or back'],
  'data-move': [isMotionName, "a motion's name"],
  'data-opens': [(v) => /^[A-Za-z0-9_-]{1,32}$/.test(v), 'a data-id'],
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
const TAKEN = /^(id|k|v|each|when|opens|open|tone|bd|bd-.*|prop-.*|bind-.*|attr-.*|mark-.*)$/;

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
