/* A design's files as the rules read them (rules.ts): what each file writes, and what is known only
   of all of them together. */
import { usedBy } from '@beetle-design/contracts/attributes';
import type { Files } from '@beetle-design/contracts/folder-files';
import { compoundsOf, declarationsOf, listOf, readStyle, type Compound, type Rule } from './css.js';
import { readMarkup, type Node } from './markup.js';
import { identityOf } from './rules.js';

/** The elements a sheet styles: by class and by tag, and every tag there is. */
interface Reach {
  byClass: Map<string, Node[]>;
  tags: Set<string>;
}

export interface Source {
  path: string;
  nodes: Node[];
  rules: Rule[];
  /** Undefined for a component on no screen: that is said already. */
  reach: Reach | undefined;
}

export interface Reading {
  sources: Source[];
  /** The first rule that says the same, in the same sheet. */
  firstOf: (rule: Rule) => Rule;
  /** False when an element a selector asks for is nowhere: the last in the sheet's reach, those around
      it in the whole design. */
  matches: (reach: Reach, selector: string) => boolean;
  /** Whether a style gives the element its size. */
  reserved: (node: Node) => boolean;
}

function reachOf(nodes: readonly Node[]): Reach {
  const reach: Reach = { byClass: new Map(), tags: new Set(['html', 'body', '*']) };
  for (const node of nodes) {
    reach.tags.add(node.tag);
    for (const name of node.classes) reach.byClass.set(name, [...(reach.byClass.get(name) ?? []), node]);
  }
  return reach;
}

function holds({ byClass, tags }: Reach, { tag, classes }: Compound): boolean {
  const [first] = classes;
  if (first === undefined) return tag === undefined || tags.has(tag);
  return (byClass.get(first) ?? []).some(
    (node) => (tag === undefined || tag === '*' || node.tag === tag) && classes.every((c) => node.classes.includes(c)),
  );
}

const isMarkup = (path: string) => path.endsWith('.html');
const nameOf = (path: string) => /([^/]+)\.html$/.exec(path)?.[1] ?? '';

function sourceOf(path: string, text: string): Source {
  const read = isMarkup(path) ? readMarkup(text) : { nodes: [], styles: [{ css: text, line: 1 }] };
  const rules = read.styles.flatMap(readStyle);
  return { path, nodes: read.nodes, rules, reach: undefined };
}

/** A screen's own file, with its id; a component kept in a screen's folder is none. */
const SCREEN = /^screens\/([^/]+?)(?:\.html$|\/(?!components\/))/;
const screenOf = (path: string) => (isMarkup(path) ? SCREEN.exec(path)?.[1] : undefined);

/** These elements and those of every component, pattern and layout placed by them, one in another. */
function withPlaced(nodes: readonly Node[], parts: ReadonlyMap<string, readonly Node[]>): Node[] {
  const all = [...nodes];
  const placed = new Set<string>();
  // The loop reaches what is added to the list as it goes.
  for (const node of all) {
    const name = usedBy(node.tag);
    if (name === undefined || placed.has(name)) continue;
    placed.add(name);
    for (const inner of parts.get(name) ?? []) all.push(inner);
  }
  return all;
}

/** By screen, what its page can draw: its files and what they place. */
function pagesOf(sources: readonly Source[]): Map<string, Reach> {
  const parts = new Map<string, Node[]>();
  const own = new Map<string, Node[]>();
  for (const { path, nodes } of sources) {
    const screen = screenOf(path);
    if (screen !== undefined) own.set(screen, [...(own.get(screen) ?? []), ...nodes]);
    else if (isMarkup(path)) parts.set(nameOf(path), nodes);
  }
  return new Map([...own].map(([screen, nodes]) => [screen, reachOf(withPlaced(nodes, parts))]));
}

/** `styles/` is one sheet for every page and a component's own styles only its elements; a style a
    screen writes reaches the whole page it draws (web/frame/scoped.ts). */
function sheets(sources: readonly Source[], everywhere: Reach, used: (name: string) => boolean) {
  const pages = pagesOf(sources);
  for (const source of sources) {
    const screen = screenOf(source.path);
    if (!isMarkup(source.path)) source.reach = everywhere;
    else if (screen !== undefined) source.reach = pages.get(screen);
    else if (used(nameOf(source.path))) source.reach = reachOf(source.nodes);
  }
}

function firsts(sources: readonly Source[]) {
  const first = new Map<Rule, Rule>();
  const shared = new Map<string, Rule>();
  for (const { path, rules } of sources) {
    const seen = isMarkup(path) ? new Map<string, Rule>() : shared;
    for (const rule of rules) {
      const key = identityOf(rule);
      if (!seen.has(key)) seen.set(key, rule);
      first.set(rule, seen.get(key) as Rule);
    }
  }
  return first;
}

/** Whether a style keeps an element's room before its picture is there: a ratio, or both sizes. */
function reservations(sources: readonly Source[]) {
  const keeps = sources
    .flatMap((s) => s.rules)
    .filter((rule) => {
      const names = new Set(declarationsOf(rule.body).map(([name]) => name));
      const sized = (a: string, b: string) => names.has(a) || names.has(b);
      return names.has('aspect-ratio') || (sized('width', 'inline-size') && sized('height', 'block-size'));
    })
    .flatMap((rule) => listOf(rule.selector).flatMap((s) => compoundsOf(s).slice(-1)));
  return (node: Node) =>
    keeps.some(
      ({ tag, classes }) =>
        (tag ?? classes[0]) !== undefined &&
        (tag === undefined || tag === '*' || tag === node.tag) &&
        classes.every((name) => node.classes.includes(name)),
    );
}

/** Reads a file at a time; `used` says whether a component is on a screen. */
export function* read(files: Files, used: (name: string) => boolean): Generator<undefined, Reading> {
  const sources: Source[] = [];
  for (const [path, text] of files) {
    if (!/\.(html|css)$/.test(path)) continue;
    sources.push(sourceOf(path, text));
    yield;
  }
  const everywhere = reachOf(sources.flatMap((s) => s.nodes));
  sheets(sources, everywhere, used);
  yield;
  const first = firsts(sources);
  return {
    sources,
    reserved: reservations(sources),
    matches: (reach, selector) =>
      compoundsOf(selector).every((c, i, all) => holds(i === all.length - 1 ? reach : everywhere, c)),
    firstOf: (rule) => first.get(rule) ?? rule,
  };
}
