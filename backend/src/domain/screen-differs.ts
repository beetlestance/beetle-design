/* Whether a screen may look different between two versions of a design: only when something it uses
   changed. It uses its own file, its states, the components it places, the style rules that can
   match them, the tokens those rules read and the content keys they bind. design.json is every
   screen's. A missed difference is worse than an extra one, so what cannot be judged counts. */
import { contentOf as mergedContent, dataLists, flatOf, isContentFor } from '@beetle-design/contracts/folders';
import { statesNamed } from '@beetle-design/contracts/address';
import { ATTR_PREFIX, fillKeyOf, MARK_PREFIX } from '@beetle-design/contracts/attributes';
import { leadsOf, markupTags, type Leads } from '@beetle-design/contracts/leads';
import { matcherOf, rulesOf, type Matcher, type Rule, type Vocabulary } from './css-rules.js';
import { elementsOf, type Element } from './design-html.js';
import { drawnEntry, drawnText, partsOf, type Files, type Parts } from './handoff-parts.js';
import { valuesOf } from './row-values.js';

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
    if (key.startsWith(ATTR_PREFIX)) {
      const name = key.slice(ATTR_PREFIX.length);
      // On a `bd-use` it fills a property, which arrives as one.
      return el.tag === 'bd-use' ? [key, name, `data-prop-${name}`] : [key, name];
    }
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

/** An at-rule that only takes part where another rule names what it defines. */
const definition = /^@(?:-\w+-)?(keyframes|font-face|property)\b\s*(.*)$/i;

function definedName(rule: Rule): string | undefined {
  const found = definition.exec(rule.selector);
  if (!found) return undefined;
  if (found[1]?.toLowerCase() !== 'font-face') return found[2]?.trim();
  return /font-family\s*:\s*["']?([^;"']+)/i.exec(rule.body)?.[1]?.trim();
}

/** A rule with what is asked of it for every screen, worked out once. */
interface Judged {
  rule: Rule;
  /** A style rule's selector; an at-rule has none. */
  matches?: Matcher;
  defines?: string | undefined;
}

const sheetOf = (css: string): Judged[] =>
  rulesOf(css).map((rule) =>
    rule.selector.startsWith('@') ? { rule, defines: definedName(rule) } : { rule, matches: matcherOf(rule.selector) },
  );

/** The rules that can reach the page, in order: those whose selector can match it, and the
    definitions they or the page's own style attributes name. */
function reaching(sheet: readonly Judged[], page: Vocabulary, inline: string): Rule[] {
  const matching = new Set(sheet.filter((j) => j.matches?.(page)).map((j) => j.rule));
  const said = [...matching].map((r) => r.body).join(';') + inline;
  return sheet
    .filter(({ rule, matches, defines }) => {
      if (matches) return matching.has(rule);
      // Any other at-rule is not judged.
      return defines ? said.includes(defines) : true;
    })
    .map((j) => j.rule);
}

/** What was made of a text, kept so that two versions that share it read it once. */
function once<V>(make: (text: string) => V): (text: string) => V {
  const made = new Map<string, V>();
  return (text) => {
    let found = made.get(text);
    if (found === undefined) made.set(text, (found = make(text)));
    return found;
  };
}

export const newMemo = () => ({
  elements: once(elementsOf),
  /** Never changed by who reads it. */
  json: once((text) => ({ value: parsed(text) })),
  sheet: once(sheetOf),
  tags: once(markupTags),
  /** The first text seen that reads so: versions that leave out the same hold one copy. */
  same: once((text) => text),
});

export type Memo = ReturnType<typeof newMemo>;

function lazy<V>(make: () => V): () => V {
  let made: { value: V } | undefined;
  return () => (made ??= { value: make() }).value;
}

const jsonOf = (memo: Memo, text: string | undefined) => (text === undefined ? undefined : memo.json(text).value);

/** The stylesheets in the order the frame joins them. */
const cssOf = (files: Files) =>
  [...files.keys()]
    .filter((p) => p.startsWith('styles/'))
    .sort()
    .map((p) => files.get(p))
    .join('\n');

/** Every value tokens.json gives each custom property, in every skin. */
function tokensOf(file: unknown): Map<string, string> {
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

/** A version's files with what every screen of it is judged by, each made when first asked for. */
export interface Version {
  files: Files;
  memo: Memo;
  sheet: () => Judged[];
  tokens: () => Map<string, string>;
  /** Every fixture, a folder screen's content by layer, and the schema, parsed. */
  content: () => (readonly [string, unknown])[];
  /** Whether some markup of it may take where a press leads from content. */
  fedLinks: () => boolean;
  /** What is left out of its markup as saying only where a press leads (contracts/src/leads.ts). */
  leads: () => Leads;
  /** The version as a reader sees it: without that. */
  seen: () => Version;
}

const isMarkup = (path: string) => /^(screens|components)\//.test(path);

/* Content says where a press leads only through `data-attr-data-go`, or a link that reads a property
   (`data-go="$to"`, the `$` perhaps as an entity); likewise for `move`. */
const FED_LINK = /data-attr-data-(go|move)|data-(go|move)\s*=\s*["']?[$&]/i;

function leadsIn(files: Files, memo: Memo): Leads {
  const under = (folder: string) => [...files].filter(([path]) => path.startsWith(folder));
  const components = under('components/').map(([path, text]) => [path.slice(11, -5), text] as const);
  const screens = under('screens/').map(([, text]) => text);
  return leadsOf({ components, screens, css: cssOf(files) }, memo.tags);
}

export function readVersion(written: Files, memo: Memo = newMemo()): Version {
  const files = flatOf(written);
  const version: Version = {
    files,
    memo,
    sheet: lazy(() => memo.sheet(cssOf(files))),
    tokens: lazy(() => tokensOf(jsonOf(memo, files.get('tokens.json')))),
    content: lazy(() => {
      const fixtures = [...files.keys()].filter((p) => p.startsWith('fixtures/')).sort();
      return [...fixtures, 'content.schema.json'].map((p) => [p, jsonOf(memo, files.get(p))] as const);
    }),
    fedLinks: lazy(() => [...files].some(([path, text]) => isMarkup(path) && FED_LINK.test(text))),
    leads: lazy(() => leadsIn(files, memo)),
    seen: lazy(() => {
      const { strip } = version.leads();
      let same = true;
      const seen = new Map(
        [...files].map(([path, text]): [string, string] => {
          const left = isMarkup(path) ? memo.same(strip(text)) : text;
          same &&= left === text;
          return [path, left];
        }),
      );
      return same ? version : readVersion(seen, memo);
    }),
  };
  return version;
}

/** The content keys a screen takes a link or motion from that some content set does not have: the
    screen is then not drawn. Those keys are otherwise not compared once links are left out. */
function lackedLinks(version: Version, screen: string): string[] {
  // Spares walking the screen a second time, as written, where nothing can be found.
  if (!version.fedLinks()) return [];
  const fed = placedBy(version, screen).fed.filter(({ name }) => name === 'data-go' || name === 'data-move');
  if (fed.length === 0) return [];
  const entry = stateEntry(version, screen) as { profiles?: string[] } | undefined;
  const schema = jsonOf(version.memo, version.files.get('content.schema.json'));
  const read = (path: string) => jsonOf(version.memo, version.files.get(path));
  const lists = dataLists(version.files, screen);
  const contents = (entry?.profiles ?? []).flatMap((profile) =>
    lists.map((data) => ({ fixture: mergedContent(version.files, { screen, profile, data }, read), schema })),
  );
  const lacked = fed.filter(({ read }) => contents.some((c) => valuesOf(c, read).includes(undefined)));
  return [...new Set(lacked.map(({ read }) => [...read.chain, read.key].join('.')))].sort();
}

/** What each content key the screen binds holds, in every fixture and in the schema. */
function contentOf(version: Version, screen: string, keys: readonly string[]): unknown[] {
  const read = version.content().filter(([path]) => isContentFor(path, screen));
  return keys.map((key) => {
    const path = key.split('.');
    const inSchema = path.flatMap((part) => ['properties', part]);
    return [
      key,
      read.map(([name, file]) => [name, at(file, name === 'content.schema.json' ? inSchema : path) ?? null]),
    ];
  });
}

const variables = (text: string) => [...text.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1] as string);

/** The tokens read from `text`, also through another token, with their values. */
function tokensRead(values: ReadonlyMap<string, string>, text: string): [string, string | null][] {
  const read = new Set(variables(text));
  for (const name of read) for (const next of variables(values.get(name) ?? '')) read.add(next);
  return [...read].sort().map((name) => [name, values.get(name) ?? null]);
}

export const stateEntry = ({ files, memo }: Version, screen: string) =>
  drawnEntry(at(jsonOf(memo, files.get('states.json')), ['screens', screen]));

/** What the screen and its components say in `<style>`, which may name a definition of styles/. */
const ownStyles = ({ memo }: Version, sources: readonly string[]) =>
  sources.flatMap((text) =>
    memo
      .elements(text)
      .filter((el) => el.tag === 'style')
      .map((el) => text.slice(el.openEnd, el.closeStart)),
  );

/** The rules that reach the screen, and the tokens they and its markup read. */
function stylesOf(version: Version, sources: string[], elements: Element[]): unknown[] {
  const page = vocabularyOf(elements);
  const inline = [...elements.map((el) => el.attrs.get('style') ?? ''), ...ownStyles(version, sources)].join(';');
  const rules = reaching(version.sheet(), page, inline);
  // A skin added or dropped changes what design.json lists, so tokens are read by what reaches.
  return [rules, tokensRead(version.tokens(), rules.map((r) => r.body).join(';') + inline + sources.join(''))];
}

/* A version's files never change, and several things ask what a screen places. */
const placed = new WeakMap<Version, Map<string, Parts>>();

export function placedBy(version: Version, screen: string): Parts {
  const screens = placed.get(version) ?? new Map<string, Parts>();
  placed.set(version, screens);
  const found = screens.get(screen) ?? partsOf(version.files, screen, version.memo.elements);
  screens.set(screen, found);
  return found;
}

/** Everything one screen is made of in a version, as one text: two versions with the same text draw
    it the same. design.json is every screen's. */
export function madeOf(version: Version, screen: string): string {
  const { files, memo } = version;
  const { components, data, kinds } = placedBy(version, screen);
  const own = [`screens/${screen}.html`, ...[...components].sort()];
  // Each component as this screen draws it, without the kinds it has no use of.
  const drawn = new Map(
    own.map((path) => {
      const text = files.get(path);
      return [path, text === undefined ? null : drawnText(text, kinds.get(path), memo.elements)] as const;
    }),
  );
  const sources = [...drawn.values()].flatMap((text) => text ?? []);
  const elements = sources.flatMap((text) => memo.elements(text));
  // A key read through `data` is inside the object it names, which is compared whole.
  const keys = [...new Set([...keysOf(elements), ...data.map((d) => d.path)])].sort();
  return JSON.stringify([
    files.get('design.json') ?? null,
    stateEntry(version, screen) ?? null,
    [...drawn],
    contentOf(version, screen, keys),
    stylesOf(version, sources, elements),
  ]);
}

/** What a reader sees of `madeOf`: where presses lead is left out, and flows.json is never in it. */
export function looksOf(version: Version, screen: string): string {
  const seen = version.seen();
  const made = madeOf(seen, screen);
  const lacked = seen === version ? [] : lackedLinks(version, screen);
  return lacked.length === 0 ? made : JSON.stringify([made, lacked]);
}
