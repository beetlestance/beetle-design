/* The attributes a component may fill per use, from the content or from a property of its use
   (`data-attr-<name>`), and the marks a state sets (`data-mark-<name>`). Both are closed: no event
   handler, `style`, `src` or anything else is reachable through them. */

export const ATTR_PREFIX = 'data-attr-';
export const MARK_PREFIX = 'data-mark-';

/** `data-attr-title="prop:label"` reads the use's `label`; without it, a content key. */
export const PROP_PREFIX = 'prop:';

const NAMED = 'role title alt placeholder value type disabled checked selected open tabindex for href'.split(' ');

export const isFillable = (name: string) => /^aria-[a-z]+$/.test(name) || NAMED.includes(name);

/** Attributes that are on by being there. */
export const isBooleanAttribute = (name: string) => ['disabled', 'checked', 'selected', 'open'].includes(name);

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
