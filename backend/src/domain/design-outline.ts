/* An agent's outline of a design (docs/system/designs.md#editing-api-agents): small by default, the
   names and ids of what it holds, and one screen's elements, presses, flows and actors when that
   screen is asked for. Pure: files in, an answer out. */
import { flatOf } from '@beetle-design/contracts/folders';
import type { DesignOutlineResponse } from '@beetle-design/contracts';
import { PRESS_ATTR, PROP_PREFIX, TEXT_ATTR, textKeyOf, usedBy } from '@beetle-design/contracts/attributes';
import { sampleBlocks, withoutSample } from '@beetle-design/contracts/sample';
import { interactionsOf } from '@beetle-design/contracts/interactions';
import { elementsOf, type Element } from './design-html.js';
import { actorsOf, flowsOf } from './links.js';
import { motionsOf } from './motions.js';
import { unheldStyles } from './unheld-styles.js';

type Screen = DesignOutlineResponse['screens'][number];
type Summary = NonNullable<Screen['elements']>[number];

const keyOf = (el: Element) =>
  el.attrs.get(TEXT_ATTR) ??
  el.attrs.get('data-v') ??
  [...el.attrs].find(([name]) => name.startsWith('data-bind-'))?.[1] ??
  [...el.attrs].map(([name, value]) => textKeyOf(name, value)).find((key) => key !== undefined) ??
  el.attrs.get('data-when');

/** The nearest element around it that has an id: a slot has none of its own. */
function holderOf({ parent }: Element): Element | undefined {
  return parent && (parent.id ? parent : holderOf(parent));
}

/** What it says was pressed; `{key}` where the content gives it. */
function pressOf({ attrs }: Element, use: boolean): string | undefined {
  const written = attrs.get(PRESS_ATTR) ?? (use ? attrs.get('press') : undefined);
  const from = attrs.get('data-attr-press') ?? attrs.get('data-attr-data-press');
  return written ?? (from && (from.startsWith(PROP_PREFIX) ? from : `{${from}}`));
}

function summary(el: Element): Summary {
  const use = usedBy(el.tag);
  const fields: [keyof Summary, string | undefined, number][] = [
    ['parent', holderOf(el)?.id, 32],
    ['class', el.attrs.get('class'), 300],
    ['key', keyOf(el), 200],
    ['each', el.attrs.get('data-each'), 200],
    ['use', use, 40],
    ['data', use === undefined ? undefined : el.attrs.get('data'), 200],
    ['slot', el.attrs.get('slot') ?? (el.tag === 'slot' ? el.attrs.get('name') : undefined), 40],
    ['press', pressOf(el, use !== undefined), 100],
    ['text', el.text, 60],
  ];
  const out: Summary = { id: el.id ?? '', tag: el.tag };
  for (const [name, value, max] of fields) if (value) Object.assign(out, { [name]: value.slice(0, max) });
  return out;
}

const summaries = (text: string): Summary[] =>
  elementsOf(text)
    .filter((e) => e.id && e.tag !== 'template')
    .map(summary);

const parse = (text: string | undefined): unknown => {
  try {
    return text === undefined ? undefined : (JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
};
const rec = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const ids = (v: unknown): string[] =>
  Array.isArray(v) ? v.flatMap((x) => (typeof rec(x).id === 'string' ? [rec(x).id as string] : [])) : [];
const strings = (v: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(rec(v)).filter((e): e is [string, string] => typeof e[1] === 'string'));

/** Content keys of a JSON Schema, dot separated; a list is `name[]`, its items' keys under it. */
function keysOf(schema: unknown, prefix = ''): string[] {
  const s = rec(schema);
  if (s.type === 'array') {
    const list = `${prefix}[]`;
    return [list, ...keysOf(s.items, list).filter((k) => k !== list)];
  }
  const entries = Object.entries(rec(s.properties));
  if (!entries.length) return prefix ? [prefix] : [];
  return entries.flatMap(([k, v]) => keysOf(v, prefix ? `${prefix}.${k}` : k));
}

const classesOf = (css: string) => [...new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1] as string))];

const screensIn = (flat: ReadonlyMap<string, string>) =>
  [...flat.keys()].flatMap((p) => /^screens\/([^/]+)\.html$/.exec(p)?.[1] ?? []).sort();

/** The file of a screen and its elements; of one kept as a folder, its index and each part. */
function writtenIn(files: ReadonlyMap<string, string>, screen: string) {
  const one = (file: string) => ({ file, elements: summaries(files.get(file) ?? '') });
  const file = `screens/${screen}.html`;
  if (files.has(file)) return one(file);
  const index = `screens/${screen}/index.html`;
  const parts = [...files.keys()].filter(
    (p) => p.startsWith(`screens/${screen}/`) && p.endsWith('.html') && p !== index,
  );
  return { ...one(index), ...(parts.length > 0 && { parts: parts.sort().map(one) }) };
}

/** The components of one folder: each name, its file and the id of its outermost element, which
    `read_element` answers whole. A screen's own are its parts. */
function componentsIn(files: ReadonlyMap<string, string>, folder: string) {
  return [...files.keys()]
    .sort()
    .filter((p) => p.startsWith(`${folder}/`) && p.endsWith('.html'))
    .map((file) => {
      const root = summaries(withoutSample(files.get(file) ?? '').text)[0]?.id;
      return { name: file.slice(file.lastIndexOf('/') + 1, -'.html'.length), file, ...(root && { id: root }) };
    });
}

/** The components and patterns without a sample: their pages show them only as screens use them. */
const unsampledIn = (files: ReadonlyMap<string, string>, listed: readonly { name: string; file: string }[]) =>
  listed.filter(({ file }) => sampleBlocks(files.get(file) ?? '').length === 0).map(({ name }) => name);

/** The screen the design opens on: the one it names, else its first. */
function entryIn(design: Record<string, unknown>, screens: readonly { id: string }[]) {
  const entry = typeof design.entry === 'string' ? design.entry : screens[0]?.id;
  return entry === undefined ? {} : { entry };
}

function screenEntry(id: string, said: unknown) {
  const s = rec(said);
  return {
    id,
    ...(typeof s.group === 'string' ? { group: s.group } : {}),
    profiles: Array.isArray(s.profiles) ? s.profiles.filter((p): p is string => typeof p === 'string') : [],
    states: ids(s.states),
  };
}

export interface Asked {
  version: string;
  files: ReadonlyMap<string, string>;
  editing: DesignOutlineResponse['editing'];
  /** The address of the design's flows, which each link is under. */
  flowsAt: string;
}

/** An agent's link is to look at what was just saved, which may be an unnamed draft. */
const linked = <T extends { id: string }>(flow: T, at: string) => ({ ...flow, link: `${at}/${flow.id}?version=draft` });

/** The whole design, small. */
export function outline({ version, files, editing, flowsAt }: Asked): DesignOutlineResponse {
  const design = rec(parse(files.get('design.json')));
  const flat = flatOf(files);
  const states = rec(rec(parse(flat.get('states.json'))).screens);
  const tokens = rec(parse(files.get('tokens.json')));
  const styles = [...files.keys()].sort().filter((p) => p.startsWith('styles/') && p.endsWith('.css'));
  const [patterns, layouts] = [componentsIn(files, 'patterns'), componentsIn(files, 'layouts')];
  const components = componentsIn(files, 'components');
  const unsampled = unsampledIn(files, [...components, ...patterns]);
  const screens = screensIn(flat).map((name) => screenEntry(name, states[name]));
  return {
    version,
    ...entryIn(design, screens),
    skins: ids(design.skins),
    viewports: ids(design.viewports),
    profiles: ids(design.profiles),
    screens,
    components,
    ...(unsampled.length > 0 && { unsampled }),
    ...(patterns.length > 0 && { patterns }),
    ...(layouts.length > 0 && { layouts }),
    styles: styles.map((file) => ({ file, classes: classesOf(files.get(file) ?? '') })),
    tokens: {
      all: strings(tokens.all),
      skins: Object.fromEntries(Object.entries(rec(tokens.skins)).map(([k, v]) => [k, strings(v)])),
    },
    keys: keysOf(parse(files.get('content.schema.json'))),
    motions: motionsOf(flat).map(({ name }) => ({ name })),
    interactions: { on: interactionsOf(flat).design },
    unheld: unheldStyles(files).map(({ file, components, repeated }) => ({ file, components, repeated })),
    flows: flowsOf(flat).map(({ id, name, start, actor }) =>
      linked({ id, name, start, ...(actor !== undefined && { actor }) }, flowsAt),
    ),
    actors: actorsOf(flat).map(({ id, name, start }) => ({ id, name, start })),
    editing,
  };
}

/** Whether a written place, `screen` or `screen.state`, is on the screen. */
const on = (screen: string) => (place: string) => place === screen || place.startsWith(`${screen}.`);

/** An actor with what differs for them on one screen. */
function actorOn(actor: ReturnType<typeof actorsOf>[number], screen: string) {
  const { id, name, start, sees = [], instead = {} } = actor;
  const here = on(screen);
  const seen = sees.filter(here);
  const taken = Object.entries(instead).filter(([from, to]) => here(from) || here(to));
  return {
    id,
    name,
    start,
    ...(seen.length > 0 && { sees: seen }),
    ...(taken.length > 0 && { instead: Object.fromEntries(taken) }),
  };
}

/** One screen: its elements by file, where its presses lead, the flows that start or end on it and
    what its actors have of it. Undefined for a screen the design lacks. */
export function screenOutline(
  { version, files, editing, flowsAt }: Asked,
  screen: string,
): DesignOutlineResponse | undefined {
  const flat = flatOf(files);
  if (!screensIn(flat).includes(screen)) return undefined;
  const states = rec(rec(parse(flat.get('states.json'))).screens);
  const { design, screens } = interactionsOf(flat);
  const here = on(screen);
  return {
    version,
    screens: [{ ...screenEntry(screen, states[screen]), ...writtenIn(files, screen) }],
    interactions: { on: design, screens: screens[screen] ? { [screen]: screens[screen] } : {} },
    flows: flowsOf(flat)
      .filter((flow) => here(flow.start) || (flow.ends !== undefined && here(flow.ends)))
      .map((flow) => linked(flow, flowsAt)),
    actors: actorsOf(flat).map((actor) => actorOn(actor, screen)),
    editing,
  };
}
