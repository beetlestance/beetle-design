/* A design's files as the rules read them (rules.ts): what each file writes, and what is known only
   of all of them together. */
import type { Files } from '@beetle-design/contracts/folder-files';
import { compoundsOf, isStyle, listOf, readStyle, type Compound, type Rule } from './css.js';
import { readMarkup, type Node } from './markup.js';
import { identityOf } from './rules.js';

/** The elements a sheet styles: by class and by tag, and every tag there is. */
interface Reach {
  byClass: Map<string, Node[]>;
  tags: Set<string>;
}

export interface Source {
  path: string;
  lines: number;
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
  /** Classes that a `:has()` looks for. */
  asked: ReadonlySet<string>;
  /** Whether a style or a state names the element, or could. */
  named: (node: Node) => boolean;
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

const lineCount = (text: string) => text.replace(/\n$/, '').split('\n').length;
const isMarkup = (path: string) => path.endsWith('.html');
const nameOf = (path: string) => /([^/]+)\.html$/.exec(path)?.[1] ?? '';

function sourceOf(path: string, text: string): Source {
  const read = isMarkup(path) ? readMarkup(text) : { nodes: [], styles: [{ css: text, line: 1 }] };
  const rules = read.styles.flatMap(readStyle);
  return { path, lines: lineCount(text), nodes: read.nodes, rules, reach: undefined };
}

/** `styles/` is one sheet for every page; a component's own styles only its elements. */
function sheets(sources: readonly Source[], everywhere: Reach, used: (name: string) => boolean) {
  for (const source of sources)
    if (!isMarkup(source.path)) source.reach = everywhere;
    else if (used(nameOf(source.path))) source.reach = reachOf(source.nodes);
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

const classesIn = (text: string) => [...text.matchAll(/\.(-?[_a-zA-Z][-\w]*)/g)].map(([, name = '']) => name);

interface Jobs {
  classes: Set<string>;
  /** A tag, or `*`, that stands in an element of a class: `div .card`, `* .stack`. */
  inside: Set<string>;
  /** Tags styled wherever they are. */
  tags: Set<string>;
}

function addJobs({ classes, inside, tags }: Jobs, selector: string) {
  for (const name of classesIn(selector)) classes.add(name);
  let around: readonly string[] = [];
  for (const { tag = '*', classes: own } of compoundsOf(selector)) {
    if (own.length > 0) around = own;
    else if (around.length > 0) for (const name of around) inside.add(`${tag} .${name}`);
    else if (tag !== '*') tags.add(tag);
  }
}

function isStyledInside(node: Node, inside: ReadonlySet<string>): boolean {
  for (let at = node.parent; at; at = at.parent)
    if (at.classes.some((name) => inside.has(`${node.tag} .${name}`))) return true;
  return (node.parent?.classes ?? []).some((name) => inside.has(`* .${name}`));
}

/** Whether a style, a state or a control names an element, in any sheet of the design. */
function jobs(sources: readonly Source[], pinned: ReadonlySet<string>) {
  const given: Jobs = { classes: new Set(), inside: new Set(), tags: new Set() };
  for (const rule of sources.flatMap((s) => s.rules).filter(isStyle))
    for (const selector of listOf(rule.selector)) addJobs(given, selector);
  return (node: Node) =>
    given.tags.has(node.tag) ||
    node.classes.some((name) => given.classes.has(name)) ||
    isStyledInside(node, given.inside) ||
    pinned.has(node.attrs.get('data-id') ?? '');
}

/** What a state or a control opens, by the last step of its address. */
const openedIn = (files: Files): Set<string> =>
  new Set(
    [...files].flatMap(([path, text]) =>
      /\.(html|json)$/.test(path)
        ? [...text.matchAll(/(?:"open"\s*:\s*|data-opens=)"([^"]*)"/g)].map(([, id = '']) => id.split('/').at(-1) ?? '')
        : [],
    ),
  );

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
  const has = sources.flatMap((s) => s.rules).flatMap((r) => r.selector.split(':has(').slice(1));
  return {
    ...{ sources, asked: new Set(has.flatMap(classesIn)), named: jobs(sources, openedIn(files)) },
    matches: (reach, selector) =>
      compoundsOf(selector).every((c, i, all) => holds(i === all.length - 1 ? reach : everywhere, c)),
    firstOf: (rule) => first.get(rule) ?? rule,
  };
}
