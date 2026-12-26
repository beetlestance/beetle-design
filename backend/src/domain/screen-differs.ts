/* Whether a screen may look different between two versions of a design: only when something it uses
   changed. It uses its own file, its states, the components it places, the style rules that can
   match them, the tokens those rules read and the content keys they bind. design.json is every
   screen's. A missed difference is worse than an extra one, so what cannot be judged counts. */
import { statesNamed } from '@beetle-design/contracts/address';
import { ATTR_PREFIX, fillKeyOf, MARK_PREFIX } from '@beetle-design/contracts/attributes';
import { canMatch, rulesOf, type Rule, type Vocabulary } from './css-rules.js';
import { elementsOf, type Element } from './design-html.js';
import { partsOf, type Files } from './handoff-parts.js';

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A file's JSON; its text when it is not JSON, so that a change is still seen. */
function parsed(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

const at = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined), value);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What the screen is made of in one version. */
function sourcesOf(files: Files, screen: string, components: Iterable<string>): string[] {
  return [`screens/${screen}.html`, ...components].flatMap((path) => files.get(path) ?? []);
}

/** What the runtime sets on a page that no file says (web/frame/render.ts). */
const RUNTIME = [
  'data-skin',
  'data-bd-file',
  'data-bd-data',
  'data-bd-use',
  'data-bd-root',
  'data-open',
  'data-id',
  'hidden',
];

/** The attributes an element gives the page, and those the runtime makes of them. */
function attributesOf(el: Element): string[] {
  return [...el.attrs.keys()].flatMap((key) => {
    if (key.startsWith('data-bind-')) return [key, `data-${key.slice('data-bind-'.length)}`];
    if (key.startsWith(MARK_PREFIX)) return [key, `data-${key.slice(MARK_PREFIX.length)}`];
    if (key.startsWith(ATTR_PREFIX)) return [key, key.slice(ATTR_PREFIX.length)];
    return el.tag === 'bd-use' && key !== 'name' && key !== 'data' ? [key, `data-prop-${key}`] : [key];
  });
}

export function vocabularyOf(elements: readonly Element[]): Vocabulary {
  const page: Vocabulary = {
    tags: new Set(['html', 'head', 'body']),
    classes: new Set(),
    ids: new Set(),
    attributes: new Set(RUNTIME),
  };
  for (const el of elements) {
    page.tags.add(el.tag.toLowerCase());
    for (const name of (el.attrs.get('class') ?? '').split(/\s+/)) if (name) page.classes.add(name);
    const id = el.attrs.get('id');
    if (id !== undefined) page.ids.add(id);
    for (const attribute of attributesOf(el)) page.attributes.add(attribute);
  }
  return page;
}

/** The content keys the elements bind: a list's own, and also its rows', which fall back to the
    content outside the list when an item has no value of its own. */
function keysOf(elements: readonly Element[]): Set<string> {
  const keys = new Set<string>();
  for (const el of elements)
    for (const [name, value] of el.attrs) {
      if (name === 'data-k' || name === 'data-v' || name === 'data-each' || name.startsWith('data-bind-'))
        keys.add(value);
      else if (name === 'data-when' && !statesNamed(value)) keys.add(value.replace(/^empty:/, ''));
      else {
        const filled = fillKeyOf(name, value);
        if (filled !== undefined) keys.add(filled);
      }
    }
  return keys;
}

function contentDiffers(start: Files, now: Files, keys: ReadonlySet<string>): boolean {
  const fixtures = [...new Set([...start.keys(), ...now.keys()])].filter((p) => p.startsWith('fixtures/'));
  const read = (files: Files) => [...fixtures, 'content.schema.json'].map((p) => parsed(files.get(p)));
  const [before, after] = [read(start), read(now)];
  return [...keys].some((key) => {
    const path = key.split('.');
    const inSchema = path.flatMap((part) => ['properties', part]);
    return before.some((file, i) => {
      const where = i < fixtures.length ? path : inSchema;
      return !same(at(file, where), at(after[i], where));
    });
  });
}

/** The stylesheets in the order the frame joins them. */
const cssOf = (files: Files) =>
  [...files.keys()]
    .filter((p) => p.startsWith('styles/'))
    .sort()
    .map((p) => files.get(p))
    .join('\n');

/** An at-rule that only takes part where another rule names what it defines. */
const definition = /^@(?:-\w+-)?(keyframes|font-face|property)\b\s*(.*)$/i;

function definedName(rule: Rule): string | undefined {
  const found = definition.exec(rule.selector);
  if (!found) return undefined;
  if (found[1]?.toLowerCase() !== 'font-face') return found[2]?.trim();
  return /font-family\s*:\s*["']?([^;"']+)/i.exec(rule.body)?.[1]?.trim();
}

/** The rules that can reach the page, in order: those whose selector can match it, and the
    definitions they or the page's own style attributes name. */
function reaching(rules: readonly Rule[], page: Vocabulary, inline: string): Rule[] {
  const matching = new Set(rules.filter((r) => !r.selector.startsWith('@') && canMatch(r.selector, page)));
  const said = [...matching].map((r) => r.body).join(';') + inline;
  return rules.filter((rule) => {
    if (matching.has(rule)) return true;
    if (!rule.selector.startsWith('@')) return false;
    const name = definedName(rule);
    // Any other at-rule is not judged.
    return name ? said.includes(name) : true;
  });
}

const variables = (text: string) => [...text.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1] as string);

/** Every value tokens.json gives each custom property, in every skin. */
function tokensOf(files: Files): Map<string, string> {
  const file = parsed(files.get('tokens.json'));
  const sets: [string, unknown][] = [['all', at(file, ['all'])]];
  const skins = at(file, ['skins']);
  if (isObject(skins)) sets.push(...Object.entries(skins));
  const out = new Map<string, string>();
  for (const [skin, set] of sets.sort(([a], [b]) => (a < b ? -1 : 1)))
    if (isObject(set))
      for (const [token, value] of Object.entries(set)) {
        const name = `--${token.replaceAll('.', '-')}`;
        out.set(name, `${out.get(name) ?? ''}${skin}=${String(value)};`);
      }
  return out;
}

/** Whether a token read from `text`, also through another token, has another value. */
function tokensDiffer(start: Files, now: Files, text: string): boolean {
  const [before, after] = [tokensOf(start), tokensOf(now)];
  const read = new Set(variables(text));
  for (const name of read) {
    if (before.get(name) !== after.get(name)) return true;
    for (const next of variables(after.get(name) ?? '')) read.add(next);
  }
  return false;
}

const stateEntry = (files: Files, screen: string) => at(parsed(files.get('states.json')), ['screens', screen]);

/** What the screen and its components say in `<style>`, which may name a definition of styles/. */
const ownStyles = (sources: readonly string[]) =>
  sources.flatMap((text) =>
    elementsOf(text)
      .filter((el) => el.tag === 'style')
      .map((el) => text.slice(el.openEnd, el.closeStart)),
  );

function stylesDiffer(start: Files, now: Files, sources: string[], elements: Element[]): boolean {
  const page = vocabularyOf(elements);
  const inline = [...elements.map((el) => el.attrs.get('style') ?? ''), ...ownStyles(sources)].join(';');
  const before = reaching(rulesOf(cssOf(start)), page, inline);
  const after = reaching(rulesOf(cssOf(now)), page, inline);
  if (!same(before, after)) return true;
  // A skin added or dropped changes what design.json lists, so tokens are read by what reaches.
  return tokensDiffer(start, now, after.map((r) => r.body).join(';') + inline + sources.join(''));
}

export function screenDiffers(start: Files, now: Files, screen: string): boolean {
  if (start.get('design.json') !== now.get('design.json')) return true;
  if (!same(stateEntry(start, screen), stateEntry(now, screen))) return true;
  const [was, is] = [partsOf(start, screen), partsOf(now, screen)];
  const components = new Set([...was.components, ...is.components]);
  const own = [`screens/${screen}.html`, ...components];
  if (own.some((path) => start.get(path) !== now.get(path))) return true;
  const sources = sourcesOf(now, screen, components);
  const elements = sources.flatMap((text) => elementsOf(text));
  // A key read through `data` is inside the object it names, which is compared whole.
  const keys = new Set([...keysOf(elements), ...[...was.data, ...is.data].map((d) => d.path)]);
  return contentDiffers(start, now, keys) || stylesDiffer(start, now, sources, elements);
}
