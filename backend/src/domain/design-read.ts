/* Reading a design small (D2 step 3): an outline instead of whole files, a search by text, and
   what one version changed against another by element. Pure: files in, answers out. */
import type { DesignOutlineResponse } from '@beetle-design/contracts';
import { textKeyOf } from '@beetle-design/contracts/attributes';
import { elementsOf, signatureOf, type Element } from './design-html.js';
import { actorsOf, flowsOf } from './links.js';
import { motionsOf } from './motions.js';
import { unheldStyles } from './unheld-styles.js';

type Summary = DesignOutlineResponse['screens'][number]['elements'][number];

const keyOf = (el: Element) =>
  el.attrs.get('data-k') ??
  el.attrs.get('data-v') ??
  [...el.attrs].find(([name]) => name.startsWith('data-bind-'))?.[1] ??
  [...el.attrs].map(([name, value]) => textKeyOf(name, value)).find((key) => key !== undefined) ??
  el.attrs.get('data-when');

function summary(el: Element): Summary {
  const fields: [keyof Summary, string | undefined, number][] = [
    ['parent', el.parent?.id, 32],
    ['class', el.attrs.get('class'), 300],
    ['k', keyOf(el), 200],
    ['each', el.attrs.get('data-each'), 200],
    ['use', el.tag === 'bd-use' ? el.attrs.get('name') : undefined, 40],
    ['data', el.tag === 'bd-use' ? el.attrs.get('data') : undefined, 200],
    ['slot', el.tag === 'bd-slot' ? el.attrs.get('name') : undefined, 40],
    ['opens', el.attrs.get('data-opens'), 300],
    ['go', el.attrs.get('data-go'), 100],
    ['move', el.attrs.get('data-move'), 100],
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

/** The classes a component's own `<style>` names; nothing without one. */
function ownClasses(text: string): { classes?: string[] } {
  const css = elementsOf(text)
    .filter((e) => !e.parent && e.tag === 'style')
    .map((e) => text.slice(e.openEnd, e.closeStart));
  return css.length ? { classes: classesOf(css.join('\n')) } : {};
}

/** A version's outline. `editing` is the caller's. */
export function outline(
  version: string,
  files: ReadonlyMap<string, string>,
  editing: DesignOutlineResponse['editing'],
  flowsAt = '',
): DesignOutlineResponse {
  const design = rec(parse(files.get('design.json')));
  const states = rec(rec(parse(files.get('states.json'))).screens);
  const tokens = rec(parse(files.get('tokens.json')));
  const paths = [...files.keys()].sort();
  const named = (folder: string, ext: string) =>
    paths
      .filter((p) => p.startsWith(`${folder}/`) && p.endsWith(ext))
      .map((p) => ({ name: p.slice(folder.length + 1, -ext.length), file: p }));
  return {
    version,
    entry: typeof design.entry === 'string' ? design.entry : '',
    skins: ids(design.skins),
    viewports: ids(design.viewports),
    profiles: ids(design.profiles),
    screens: named('screens', '.html').map(({ name, file }) => {
      const s = rec(states[name]);
      return {
        id: name,
        file,
        ...(typeof s.group === 'string' ? { group: s.group } : {}),
        profiles: Array.isArray(s.profiles) ? s.profiles.filter((p): p is string => typeof p === 'string') : [],
        states: ids(s.states),
        elements: summaries(files.get(file) ?? ''),
      };
    }),
    components: named('components', '.html').map(({ name, file }) => ({
      name,
      file,
      elements: summaries(files.get(file) ?? ''),
      ...ownClasses(files.get(file) ?? ''),
    })),
    styles: named('styles', '.css').map(({ file }) => ({ file, classes: classesOf(files.get(file) ?? '') })),
    tokens: {
      all: strings(tokens.all),
      skins: Object.fromEntries(Object.entries(rec(tokens.skins)).map(([k, v]) => [k, strings(v)])),
    },
    keys: keysOf(parse(files.get('content.schema.json'))),
    motions: motionsOf(files),
    unheld: unheldStyles(files),
    // An agent's link is to look at what was just saved, which may be an unnamed draft.
    flows: flowsOf(files).map((flow) => ({ ...flow, link: `${flowsAt}/${flow.id}?version=draft` })),
    actors: actorsOf(files),
    editing,
  };
}

/** Lines containing the text (case ignored), with the first element id on the line. */
export function search(files: ReadonlyMap<string, string>, query: string, limit = 100) {
  const needle = query.toLowerCase();
  const matches: { file: string; line: number; id?: string; text: string }[] = [];
  let truncated = false;
  for (const path of [...files.keys()].sort()) {
    const lines = (files.get(path) ?? '').split('\n');
    for (const [i, line] of lines.entries()) {
      if (!line.toLowerCase().includes(needle)) continue;
      if (matches.length >= limit) {
        truncated = true;
        break;
      }
      const id = /data-id="([A-Za-z0-9_-]{1,32})"/.exec(line)?.[1];
      matches.push({ file: path, line: i + 1, ...(id ? { id } : {}), text: line.trim().slice(0, 200) });
    }
  }
  return { matches, truncated };
}

type Change = { file: string; id: string; change: 'added' | 'removed' | 'changed' };

const shapes = (text: string | undefined) =>
  new Map(text === undefined ? [] : elementsOf(text).flatMap((e) => (e.id ? [[e.id, signatureOf(e)] as const] : [])));

function elementChanges(path: string, a: string | undefined, b: string | undefined): Change[] {
  const before = shapes(a);
  const after = shapes(b);
  const out: Change[] = [];
  for (const [id, shape] of after) {
    const old = before.get(id);
    if (old === undefined) out.push({ file: path, id, change: 'added' });
    else if (old !== shape) out.push({ file: path, id, change: 'changed' });
  }
  for (const id of before.keys()) if (!after.has(id)) out.push({ file: path, id, change: 'removed' });
  return out;
}

/** Files and elements that differ between two versions' files. */
export function changes(from: ReadonlyMap<string, string>, to: ReadonlyMap<string, string>) {
  const paths = [...new Set([...from.keys(), ...to.keys()])].sort();
  const files = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
  const elements: Change[] = [];
  for (const path of paths) {
    const a = from.get(path);
    const b = to.get(path);
    if (a === b) continue;
    (a === undefined ? files.added : b === undefined ? files.removed : files.changed).push(path);
    if (path.endsWith('.html')) elements.push(...elementChanges(path, a, b));
  }
  return { files, elements: elements.slice(0, 5000) };
}
