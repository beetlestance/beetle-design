/* What a design kept as folders adds to a parsed one: each state's own page and the content it reads
   (contracts/src/folders.ts). Plain data, since a parsed design is handed on to the renderer. A design
   of flat files has none of it, and is read as before. */
import { contentFiles, folderStates, idsShown, laidPage, mergeContent, pageOf } from '@beetle-design/contracts/folders';
import type { Design, FileProblem, ScreenDef } from './model.js';

type Content = Record<string, unknown>;
type Files = ReadonlyMap<string, string>;

export interface FolderPage {
  /** Its markup, in `markup`: states that show the same share it. */
  html: number;
  /** By profile, the names of the layers its content is made of, the later over the earlier. */
  content: Record<string, string[]>;
}

export interface Folders {
  markup: string[];
  layers: Record<string, Content>;
  /** By screen, then state. */
  pages: Record<string, Record<string, FolderPage>>;
  /** By screen, the first state that shows an element, by the `data-id` its files write. */
  shown: Record<string, Record<string, string>>;
}

export const isLayer = (path: string) => /^fixtures\/[^/]*~/.test(path);

function layersOf(files: Files, problems: FileProblem[]): Folders['layers'] {
  const out: Folders['layers'] = {};
  for (const [path, text] of files)
    if (isLayer(path))
      try {
        out[path] = JSON.parse(text) as Content;
      } catch (error) {
        problems.push({ file: path, message: `Not valid JSON: ${(error as Error).message}` });
      }
  return out;
}

/** The pages and content of the screens kept as folders; undefined when the design has none. */
export function foldersOf(
  source: Files,
  flat: Files,
  screens: readonly ScreenDef[],
  problems: FileProblem[],
): Folders | undefined {
  if (flat === source) return undefined;
  const folders: Folders = { markup: [], layers: layersOf(flat, problems), pages: {}, shown: {} };
  const at = new Map<string, number>();
  const kept = (html: string) => {
    const known = at.get(html) ?? folders.markup.push(html) - 1;
    at.set(html, known);
    return known;
  };
  for (const { id, profiles } of screens) {
    const states = folderStates(flat, id);
    if (!states) continue;
    const pages: Record<string, FolderPage> = {};
    const shown: Record<string, string> = {};
    for (const state of states) {
      const content = Object.fromEntries(profiles.map((p) => [p, contentFiles(flat, id, p, state.data)]));
      pages[state.id] = { html: kept(pageOf(flat, id, state.id) ?? ''), content };
      for (const element of idsShown(source, id, state)) shown[element] ??= state.id;
    }
    folders.pages[id] = pages;
    folders.shown[id] = shown;
  }
  return folders;
}

const pageAt = ({ folders }: Design, screen: string, state?: string): FolderPage | undefined => {
  const pages = folders?.pages[screen];
  return pages && ((state === undefined ? undefined : pages[state]) ?? Object.values(pages)[0]);
};

/** The markup drawn for a state: what it shows, or a flat screen's one file. */
export function htmlOf(design: Design, screen: string, state: string): string | undefined {
  const page = pageAt(design, screen, state);
  return page ? design.folders?.markup[page.html] : design.html[screen];
}

/* The same object for the same layers, so that what is kept for a content is found again. */
const merged = new WeakMap<Design['fixtures'], Map<string, Content>>();

function mergedOf(design: Design, names: readonly string[]): Content {
  const read = (name: string) =>
    design.folders?.layers[name] ?? design.fixtures[name.slice('fixtures/'.length, -5)] ?? {};
  const known = merged.get(design.fixtures) ?? new Map<string, Content>();
  merged.set(design.fixtures, known);
  const key = names.join('\n');
  const made = known.get(key) ?? mergeContent(names.map(read));
  known.set(key, made);
  return made;
}

/** A state with others laid over it: its page, what it opens and its content in a profile. */
export function laidPageOf(
  design: Design,
  flat: Files,
  spot: { screen: string; state: string; over: readonly string[] },
  profile: string,
) {
  const page = laidPage(flat, spot);
  return page && { ...page, fixture: mergedOf(design, contentFiles(flat, spot.screen, profile, page.data)) };
}

/** What a screen reads in a profile, in one of its states; the first without one. */
export function contentAt(design: Design, screen: string, profile: string, state?: string): Content | undefined {
  const page = pageAt(design, screen, state);
  if (!page) return design.boards?.[screen]?.fixture ?? design.fixtures[profile];
  return mergedOf(design, page.content[profile] ?? Object.values(page.content)[0] ?? []);
}

/** A folder screen's files in a profile, each by itself: the words apart from the rest, and those one
    state reads, the later winning. */
export function readBy(design: Design, screen: string, profile: string) {
  const pages = design.folders?.pages[screen] ?? {};
  const names = [...new Set(Object.values(pages).flatMap((page) => page.content[profile] ?? []))];
  const read = (name: string) => mergedOf(design, [name]);
  const words = (name: string) => name.endsWith('~words.json');
  return {
    words: names.filter(words).map(read),
    data: names.filter((name) => !words(name)).map(read),
    of: (state: string) => (pages[state]?.content[profile] ?? []).map(read),
  };
}

/** All a screen's states read in a profile, each file once: together, and by where it is kept, shared
    with other screens or the screen's own. A copy per state would not fit in the worker's browser. */
export function contentsOf(design: Design, screen: string, profile: string) {
  const pages = Object.values(design.folders?.pages[screen] ?? {});
  if (pages.length === 0) {
    const content = design.boards?.[screen]?.fixture ?? design.fixtures[profile];
    return { all: content, shared: [content], own: [] };
  }
  const names = [...new Set(pages.flatMap((page) => page.content[profile] ?? []))];
  const mine = (name: string) => name.startsWith(`fixtures/${screen}~`);
  const read = (name: string) => mergedOf(design, [name]);
  return {
    all: mergedOf(design, names),
    shared: names.filter((name) => !mine(name)).map(read),
    own: names.filter(mine).map((name) => [name, read(name)]),
  };
}

/** Content for a part seen by itself, on no screen: everything the screens read, what holds in every
    state over what one state says. */
export function contentOfAll(design: Design, profile: string): Content | undefined {
  const { folders } = design;
  if (!folders) return design.fixtures[profile];
  const first = Object.keys(folders.pages).map((screen) => pageAt(design, screen)?.content[profile] ?? []);
  const base = new Set(first.flat());
  const rest = Object.keys(folders.layers).filter((name) => !base.has(name));
  return mergedOf(design, [...rest, ...base]);
}
