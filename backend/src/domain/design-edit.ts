/* Editing a design by operations (D2 step 3, decision 006): each operation names its target and
   changes only that, in order, on the files of the base version. The caller checks the result
   as a whole (designChecks) and stores it as one checkpoint, or refuses every operation.
   Pure: files in, files out. */
import { OWN_COMPONENT } from '@beetle-design/contracts/folder-files';
import { fileHolding, flatPath, idsBeside } from '@beetle-design/contracts/folders';
import type { DesignOperationsRequest } from '@beetle-design/contracts';
import { designPathPattern, type DesignProblem } from './design.js';
import {
  ensureIds,
  insert,
  MarkupError,
  move,
  rememberingParse,
  remove,
  setAttribute,
  type elementsOf,
} from './design-html.js';
import { renamePress } from './rename-press.js';
import { partsOf, screensPlacing } from './handoff-parts.js';

export type DesignOperation = DesignOperationsRequest['operations'][number];

export interface Edited {
  files: Map<string, string>;
  /** Paths the operations changed, created or deleted. */
  touched: Set<string>;
  inserted: { operation: number; file: string; id: string }[];
}

class Refusal extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

/** As the file was written: one on a single line stays so, or a large one would pass the size limit
    by its indentation alone. */
const jsonText = (value: unknown, before: string) =>
  before.trim().length < 3 || before.trim().includes('\n')
    ? `${JSON.stringify(value, null, 2)}\n`
    : JSON.stringify(value);

function readFile(files: Map<string, string>, path: string): string {
  const text = files.get(path);
  if (text !== undefined) return text;
  const folder = path.replace(/\.html$/, '/');
  const kept = [...files.keys()].some((p) => p.startsWith(folder) && path.startsWith('screens/'));
  throw new Refusal(
    path,
    kept ? `does not exist: the screen is kept in ${folder}; name one of its files` : 'does not exist',
  );
}

function readJson(files: Map<string, string>, path: string): unknown {
  try {
    return JSON.parse(readFile(files, path)) as unknown;
  } catch (e) {
    if (e instanceof Refusal) throw e;
    throw new Refusal(path, 'is not valid JSON');
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

type Container = Record<string, unknown> | unknown[];

/** The key as an index into a list: digits without a leading zero; `-` (the end) only to add. */
function indexIn(list: unknown[], key: string, path: string, adding: boolean): number {
  const index = key === '-' ? list.length : /^(0|[1-9][0-9]{0,8})$/.test(key) ? Number(key) : -1;
  if (index < 0 || index > list.length || (index === list.length && !adding))
    throw new Refusal(path, `has no list item ${key}`);
  return index;
}

/** Keys that would reach an object's prototype. */
const reserved = new Set(['__proto__', 'constructor', 'prototype']);

/** The container under `key`, made an object when it is not a container yet. */
function child(node: Container, key: string, path: string): Container {
  const at = Array.isArray(node) ? indexIn(node, key, path, true) : key;
  const current = Object.hasOwn(node, at) ? (node as Record<string | number, unknown>)[at] : undefined;
  if (isRecord(current)) return current as Container;
  const made = {};
  (node as Record<string | number, unknown>)[at] = made;
  return made;
}

/** Sets or removes `key` of the container. */
function setLast(node: Container, key: string, value: unknown, path: string): void {
  if (Array.isArray(node)) {
    const index = indexIn(node, key, path, value !== undefined);
    if (value === undefined) node.splice(index, 1);
    else node[index] = value;
    return;
  }
  if (value !== undefined) node[key] = value;
  else if (Object.hasOwn(node, key)) delete node[key];
  else throw new Refusal(path, `has no ${key}`);
}

/** Sets (or, with undefined, removes) the value at a path of keys, creating objects on the way. */
function setIn(root: unknown, keys: readonly string[], value: unknown, path: string): unknown {
  const last = keys.at(-1);
  if (last === undefined) {
    if (value === undefined) throw new Refusal(path, 'cannot remove the whole file');
    return value;
  }
  if (!isRecord(root)) throw new Refusal(path, 'is not a JSON object');
  const bad = keys.find((k) => reserved.has(k));
  if (bad) throw new Refusal(path, `cannot use the key ${bad}`);
  if (depthOf(value) > 32) throw new Refusal(path, 'the value nests more than 32 deep');
  let node = root as Container;
  for (const key of keys.slice(0, -1)) node = child(node, key, path);
  setLast(node, last, value, path);
  return root;
}

/** How deep a JSON value nests, counted without recursion; stops past 33. */
function depthOf(value: unknown): number {
  let deepest = 0;
  const stack: [unknown, number][] = [[value, 0]];
  for (let item = stack.pop(); item && deepest <= 32; item = stack.pop()) {
    const [v, d] = item;
    deepest = Math.max(deepest, d);
    if (isRecord(v)) for (const inner of Object.values(v)) stack.push([inner, d + 1]);
  }
  return deepest;
}

const pointerKeys = (pointer: string) =>
  pointer
    .slice(1)
    .split('/')
    .map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'));

function setJson(files: Map<string, string>, path: string, keys: string[], value: unknown): void {
  if (!path.endsWith('.json')) throw new Refusal(path, 'is not a JSON file');
  files.set(path, jsonText(setIn(readJson(files, path), keys, value, path), readFile(files, path)));
}

/** An address (`m1/title`) names an element a component draws, which is written once for every use:
    an edit there is aimed at the component, by name, and never guessed. */
function refuseAddress(files: Map<string, string>, path: string, ids: readonly string[]): void {
  const address = ids.find((id) => id.includes('/'));
  if (address === undefined) return;
  const screen = screenOf(path);
  // Read as it is now: an operation before this one may have changed it.
  const drawn = screen === undefined ? undefined : partsOf(new Map(files), screen).addresses.get(address);
  if (!drawn) {
    const why = screen === undefined ? 'an address is only a screen’s: use the data-id here' : 'it is not drawn';
    throw new Refusal(path, `has no element ${address} to edit; ${why}`);
  }
  const use = address.slice(0, address.lastIndexOf('/'));
  const found = { file: fileHolding(files, drawn.file, drawn.id), id: drawn.id };
  const users = screensPlacing(new Map(files), drawn.file);
  // A use inside a component is written there, not in the screen.
  const own = use.includes('/') ? 'the use it is drawn by' : `the use ${use}`;
  throw new Refusal(
    path,
    `does not hold ${address}: it is element ${found.id} of ${found.file}, used on ${users} ${users === 1 ? 'screen' : 'screens'}. Edit it with file ${found.file} and id ${found.id}, which changes every use; to change only this one, edit ${own} or the content it reads`,
  );
}

/** The file an edit of these elements is made in: a screen kept as a folder, and a component, may be
    named as `screens/inbox.html` and `components/button.html` wherever they are kept. */
function holding(files: Map<string, string>, asked: string, ids: readonly string[]): string {
  refuseAddress(files, asked, ids);
  const held = [...new Set(ids.map((id) => fileHolding(files, asked, id)))];
  if (held.length > 1)
    throw new Refusal(asked, `keeps ${ids.join(' and ')} in different files: remove one and insert it in the other`);
  return held[0] ?? asked;
}

function markup(files: Map<string, string>, path: string, edit: (text: string) => string): void {
  if (!path.endsWith('.html')) throw new Refusal(path, 'is not markup');
  try {
    files.set(path, edit(readFile(files, path)));
  } catch (e) {
    if (e instanceof MarkupError) throw new Refusal(path, e.message);
    throw e;
  }
}

type Args = { [K in keyof DesignOperation]-?: NonNullable<DesignOperation[K]> };
type Parse = typeof elementsOf;
/** Each answers the file it touched, or the files. */
type Handlers = { [K in keyof Args]: (files: Map<string, string>, arg: Args[K], parse: Parse) => string | string[] };

function renameOperation(files: Map<string, string>, asked: Args['renamePress'], parse: Parse): string[] {
  let changed;
  try {
    changed = renamePress(files, asked, { parse, write: jsonText });
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof MarkupError)
      throw new Refusal('/', 'cannot rename while a file is not well formed');
    throw e;
  }
  if (changed.found === 0) throw new Refusal('/', `writes no press ${asked.from}`);
  if (changed.taken > 0)
    throw new Refusal('/', `writes ${asked.to} already, which the rename would merge with ${asked.from}`);
  for (const [path, text] of changed.files) files.set(path, text);
  return [...changed.files.keys()];
}

function replaceOnce(files: Map<string, string>, { file: asked, old, new: next }: Args['replace']): string {
  const file = fileHolding(files, asked, '');
  const text = readFile(files, file);
  const first = text.indexOf(old);
  if (first === -1) throw new Refusal(file, 'does not contain the old text');
  if (text.indexOf(old, first + 1) !== -1) throw new Refusal(file, 'contains the old text more than once');
  files.set(file, text.slice(0, first) + next + text.slice(first + old.length));
  return file;
}

/** Each operation, applied. */
const handlers: Handlers = {
  setToken: (files, { skin, name, value }) => {
    setJson(files, 'tokens.json', skin === 'all' ? ['all', name] : ['skins', skin, name], value ?? undefined);
    return 'tokens.json';
  },
  setAttribute: (files, { file: asked, id, name, value }, parse) => {
    const file = holding(files, asked, [id]);
    markup(files, file, (t) => setAttribute(t, id, name, value, parse));
    return file;
  },
  insert: (files, { file: asked, target, at, html }, parse) => {
    const file = holding(files, asked, [target]);
    markup(files, file, (t) => insert(t, target, at, html, parse));
    return file;
  },
  move: (files, { file: asked, id, target, at }, parse) => {
    const file = holding(files, asked, [id, target]);
    markup(files, file, (t) => move(t, id, target, at, parse));
    return file;
  },
  remove: (files, { file: asked, id }, parse) => {
    const file = holding(files, asked, [id]);
    markup(files, file, (t) => remove(t, id, parse));
    return file;
  },
  replace: replaceOnce,
  renamePress: renameOperation,
  setJson: (files, arg) => {
    setJson(files, arg.file, pointerKeys(arg.pointer), 'value' in arg ? arg.value : undefined);
    return arg.file;
  },
  setFixture: (files, arg) => {
    const path = `fixtures/${arg.profile}.json`;
    setJson(files, path, arg.key.split('.'), 'value' in arg ? arg.value : undefined);
    return path;
  },
  writeFile: (files, { file, text }) => {
    if (!designPathPattern.test(file)) throw new Refusal(file, 'is not a path a design holds');
    if (files.has(file)) throw new Refusal(file, 'exists already; change it by operations');
    files.set(file, text);
    return file;
  },
  deleteFile: (files, { file }) => {
    if (!files.delete(file)) throw new Refusal(file, 'does not exist');
    return file;
  },
};

function apply(files: Map<string, string>, op: DesignOperation, parse: Parse): string[] {
  const [name, arg] = Object.entries(op)[0] as [keyof Handlers, never];
  return [handlers[name](files, arg, parse)].flat();
}

/** The new ids of elements an operation put into a file, found by comparing ids before and after. */
const idsIn = (text: string, parse: Parse) => new Set(parse(text).flatMap((e) => (e.id ? [e.id] : [])));

/** The files being edited, with what one application of operations reads them with. */
interface Draft {
  files: Map<string, string>;
  random: () => number;
  /** Most operations change a file the one before read, so each text is parsed once. */
  parse: Parse;
}

/** Gives ids to the elements of a markup file; answers every id it then has. */
function idsAfterEnsuring({ files, random, parse }: Draft, path: string): Set<string> {
  const text = files.get(path);
  if (text === undefined || !path.endsWith('.html')) return new Set();
  const withIds = ensureIds(text, random, idsBeside(files, path), parse).text;
  files.set(path, withIds);
  return idsIn(withIds, parse);
}

/** Applies one operation; an insert or a new file gets its ids now, so the answer can name them. */
function applyOne(draft: Draft, op: DesignOperation): { paths: string[]; path: string; ids: string[] } {
  const { files, parse } = draft;
  const { insert: into } = op;
  const target = into ? fileHolding(files, into.file, into.target) : op.writeFile?.file;
  if (target === undefined) return { paths: apply(files, op, parse), path: '', ids: [] };
  // Elements already there get their ids first, so the answer names only what was inserted.
  const known = idsAfterEnsuring(draft, target);
  const [path = target] = apply(files, op, parse);
  return { paths: [path], path, ids: [...idsAfterEnsuring(draft, path)].filter((id) => !known.has(id)) };
}

/** The problem an operation's refusal names; anything else is not the caller's fault. */
function problemOf(e: unknown, operation: number, op: DesignOperation): DesignProblem {
  if (e instanceof Refusal) return { operation, path: e.path, message: e.message };
  if (e instanceof MarkupError) {
    const arg = Object.values(op)[0] as { file?: string } | undefined;
    return { operation, path: arg?.file ?? '/', message: e.message };
  }
  throw e;
}

/** Gives ids in a markup file; markup an operation left misshapen keeps its text, and the
    design's checks then refuse it. */
function giveIds({ files, random, parse }: Draft, path: string): void {
  const text = files.get(path);
  if (text === undefined || !path.endsWith('.html')) return;
  try {
    files.set(path, ensureIds(text, random, idsBeside(files, path), parse).text);
  } catch (e) {
    if (!(e instanceof MarkupError)) throw e;
  }
}

/** Applies every operation in order; then gives each element without an id one. Refuses at the
    first operation that cannot apply, naming it. It pauses after each operation and file, so that
    whoever runs it may let other work in. */
export function* operationSteps(
  base: ReadonlyMap<string, string>,
  operations: readonly DesignOperation[],
  random: () => number,
): Generator<void, { ok: true; edited: Edited } | { ok: false; problems: DesignProblem[] }> {
  const files = new Map(base);
  const draft: Draft = { files, random, parse: rememberingParse() };
  const touched = new Set<string>();
  const inserted: Edited['inserted'] = [];
  for (const [index, op] of operations.entries()) {
    try {
      const { paths, path, ids } = applyOne(draft, op);
      for (const changed of paths) touched.add(changed);
      for (const id of ids) inserted.push({ operation: index, file: path, id });
    } catch (e) {
      return { ok: false, problems: [problemOf(e, index, op)] };
    }
    yield;
  }
  for (const path of touched) {
    giveIds(draft, path);
    yield;
  }
  return { ok: true, edited: { files, touched, inserted } };
}

/** The screen a path belongs to, for locks: `screens/<id>.html`, or a file of its folder or its words. */
export const screenOf = (path: string): string | undefined =>
  (OWN_COMPONENT.exec(path) ?? /^screens\/([a-z0-9-]+)\.html$/.exec(flatPath(path)))?.[1];
