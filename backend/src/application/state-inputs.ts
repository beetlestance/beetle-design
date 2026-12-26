/* Split values only when every possible consumer has a known state gate.
   Keep selectors, declaration order, content paths and missing values shared. */
import type { Rule } from '../domain/css-rules.js';
import type { Element } from '../domain/design-html.js';

type Uses = Map<string, Set<string> | null>;
type Content = [string, [string, unknown][]][];
type Styles = [Rule[], [string, string | null][]];
type Scope = { el: Element; states: string[] | undefined };
type Add = (states: Set<string>, input: unknown) => void;

function add(uses: Uses, name: string, states: Iterable<string> | null | undefined) {
  const old = uses.get(name);
  if (!states || old === null) {
    uses.set(name, null);
    return;
  }
  const names = old ?? new Set<string>();
  for (const state of states) names.add(state);
  uses.set(name, names);
}

// Only a simple text binding can vary. A list, relative path, or another
// way to bind content could make the same text visible outside the gate.
function textInputs(scopes: Scope[], content: Content, include: Add) {
  const keys: Uses = new Map();
  for (const { el, states } of scopes) {
    if (el.attrs.has('data') || [...el.attrs.keys()].some((k) => /^data-(each$|v$|attr-|bind-)/.test(k)))
      return content;
    const key = el.attrs.get('data-k');
    if (key) add(keys, key, el.children.length ? null : states);
  }
  return content.map(([key, values]) => {
    const states = keys.get(key);
    if (!states?.size) return [key, values];
    return [
      key,
      values.map(([path, value]) => {
        if (!path.startsWith('fixtures/') || typeof value !== 'string' || !value.trim()) return [path, value];
        include(states, [key, path, value]);
        return [path];
      }),
    ];
  });
}

const colour = /^(?:color|background-color|border-color):\s*(?:[a-zA-Z]+|#[\da-fA-F]{3,8}|var\(\s*--[\w-]+\s*\))$/;
function privateRules(scopes: Scope[], rules: Rule[], include: Add) {
  const classes: Uses = new Map();
  for (const { el, states } of scopes) {
    for (const name of (el.attrs.get('class') ?? '').split(/[\t\n\f\r ]+/)) {
      if (name) add(classes, name.toLowerCase(), states);
    }
  }
  const tokens: Uses = new Map();
  const shared = rules.map((rule, i) => {
    const name = /^\.([\w-]+)$/.exec(rule.selector)?.[1];
    const states = name && colour.test(rule.body) && !rule.context ? classes.get(name.toLowerCase()) : null;
    for (const [token] of (rule.context + ' ' + rule.selector + ' ' + rule.body).matchAll(/--[\w-]+/g))
      add(tokens, token, states);
    if (!states?.size) return rule;
    include(states, [i, rule]);
    return { ...rule, body: null };
  });
  return { shared, tokens };
}

// A presentation attribute (for example an SVG fill) can also consume a token.
const outsideSheet = ({ el }: Scope) =>
  el.tag === 'style' ||
  el.attrs.has('style') ||
  el.attrs.has('data-attr-class') ||
  [...el.attrs.values()].some((value) => /var\s*\(|\\/i.test(value));

function styleInputs(scopes: Scope[], [rules, values]: Styles, include: Add) {
  // Inline declarations, dynamic class names or token aliases can introduce
  // dependencies not visible in the stylesheet rule list.
  if (scopes.some(outsideSheet)) return [rules, values];
  const { shared, tokens } = privateRules(scopes, rules, include);
  for (const [, value] of values) for (const [name] of (value ?? '').matchAll(/--[\w-]+/g)) tokens.set(name, null);
  return [
    shared,
    values.map(([name, value]) => {
      const states = tokens.get(name);
      if (!states?.size || !value || !/^(?:[\w-]+=#[\da-fA-F]{3,8};)+$/.test(value)) return [name, value];
      include(states, [name, value]);
      return [name, true];
    }),
  ];
}

export function stateInputs(scopes: Scope[], content: Content, styles: Styles, include: Add) {
  return [textInputs(scopes, content, include), styleInputs(scopes, styles, include)];
}
