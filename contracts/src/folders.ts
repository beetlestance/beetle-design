/* A screen is a folder (docs/system/designs.md#screens-as-folders): `flatOf` reads a design's files
   as if each screen were one file, so that everything that asks about a screen, its components,
   content and states reads it in one place; `pageOf` is what one state shows, and no more.
   Pure: the server and the page share it. */
import {
  type Files,
  type FolderState,
  idsIn,
  laidOver,
  type Line,
  OWN_COMPONENT,
  partsIn,
  readJson,
  readable,
  saysNothing,
  screenFolders,
  statesOf,
  unionOf,
} from './folder-files.js';
import { type Sample, SAMPLED, sampleOf, type Stripped, withoutSample, writtenLine } from './sample.js';

export { fileHolding, idsBeside, isBase64, type FolderState } from './folder-files.js';

const COMPONENT = /^(?:components\/[a-z0-9-]+\/|patterns\/)([a-z0-9-]+\.html)$/;
const LAYOUT = /^layouts\/([a-z0-9-]+\.html)$/;
const LOCALE = /^locales\/([a-z-]+)\/([a-z0-9-]+)\.json$/;
const DATA = /^screens\/([a-z0-9-]+)\/data\/([a-z0-9-]+)\.json$/;
const FOLDER = /^(components\/[^/]+\/|patterns\/|layouts\/|locales\/|assets\/|screens\/[^/]+\/)/;
/** Read beside the design's files, not as part of one. */
const AS_WRITTEN = /\/interactions\.json$/;

/* Content is kept in layers beside the profiles' own, under names no file of a design can have. */
const COMMON = 'fixtures/~words.json';
const wordsOf = (screen: string) => `fixtures/${screen}~~words.json`;
const wordsAt = (name: string) => (name === 'common' ? COMMON : wordsOf(name));
const dataOf = (screen: string, name: string) => `fixtures/${screen}~${name}.json`;

/** The language drawn: English where there is one, else the first. */
function languageOf(files: Files): string | undefined {
  const all = [...files.keys()].flatMap((path) => LOCALE.exec(path)?.[1] ?? []).sort();
  return all.includes('en') ? 'en' : all[0];
}

/** The name, with `.html`, of the component or layout the file holds; undefined for any other. */
function componentFile(path: string): string | undefined {
  const own = OWN_COMPONENT.exec(path)?.[2];
  return own === undefined ? (COMPONENT.exec(path) ?? LAYOUT.exec(path))?.[1] : `${own}.html`;
}

/** Where a file is read from in the flat design; undefined for one that is not read by itself. */
function placeOf(path: string, language: string | undefined): string | undefined {
  if (!FOLDER.test(path) || AS_WRITTEN.test(path)) return path;
  const component = componentFile(path);
  if (component) return `components/${component}`;
  const words = LOCALE.exec(path);
  if (words) return words[1] === language ? wordsAt(words[2] as string) : undefined;
  const data = DATA.exec(path);
  return data ? dataOf(data[1] as string, data[2] as string) : undefined;
}

/** The file of the flat design that shows what a file holds; the path itself for one read as it is. */
export function flatPath(path: string): string {
  const component = componentFile(path);
  if (component) return `components/${component}`;
  const words = LOCALE.exec(path)?.[2];
  const screen = /^screens\/([^/]+)\//.exec(path)?.[1] ?? (words === 'common' ? undefined : words);
  return screen === undefined ? path : `screens/${screen}.html`;
}

interface Folded {
  source: Files;
  /** By flat path, the file it was read from. */
  from: Map<string, string>;
  /** By screen, where each line of its markup was written. */
  lines: Map<string, Line[]>;
  states: Map<string, FolderState[]>;
  pages: Map<string, string>;
  /** By component, its sample, and by flat path where the sample's lines were. */
  samples: Map<string, Sample>;
  cuts: Map<string, Stripped['cuts']>;
}

const folds = new WeakMap<Files, Folded>();
const flats = new WeakMap<Files, Files>();

/** The order the screens are listed in: as design.json says, then as states.json has them, then by name. */
function inOrder(files: Files, entries: Record<string, unknown>): Record<string, unknown> {
  const said = readJson(files.get('design.json'))?.screens;
  const first = Array.isArray(said) ? said.filter((id): id is string => typeof id === 'string') : [];
  const ids = [...new Set([...first.filter((id) => Object.hasOwn(entries, id)), ...Object.keys(entries)])];
  return Object.fromEntries(ids.map((id) => [id, entries[id]]));
}

/** The entry `states.json` would have for the screen, with what each state shows and reads. */
function entryOf(files: Files, screen: string, states: readonly FolderState[]) {
  const said = readJson(files.get(`screens/${screen}/states.json`)) ?? {};
  return {
    ...(typeof said.group === 'string' && { group: said.group }),
    profiles: Array.isArray(said.profiles) ? (said.profiles as unknown[]) : [],
    states: states.map(({ id, open, show, data }) => ({ id, ...(open !== null && { start: { open } }), show, data })),
  };
}

/** A layout and a screen's own component are drawn as components, and listed as none. What says
    `data-piece` itself keeps its own: the first of two attributes is the one read. */
function unlisted(path: string, text: string): string {
  const own = OWN_COMPONENT.test(path);
  if (!own && !LAYOUT.test(path)) return text;
  if (/<template\b[^>]*\sdata-piece\b/.test(text)) return text;
  return text.replace(/<template\b/, `<template data-piece="${own ? 'screen' : 'layout'}"`);
}

/** A component's file as every page but its own reads it, its sample kept beside. */
function plain(folded: Folded, path: string, place: string, text: string): string {
  const name = SAMPLED.exec(path)?.[1];
  const sample = name === undefined ? undefined : sampleOf(text);
  if (!sample) return text;
  const { text: rest, cuts } = withoutSample(text);
  folded.samples.set(name as string, {
    ...sample,
    ...(sample.markup !== undefined && { markup: readable(folded.source, sample.markup) }),
  });
  folded.cuts.set(place, cuts);
  return rest;
}

function readFiles(files: Files, out: Map<string, string>, folded: Folded): void {
  const language = languageOf(files);
  for (const [path, text] of files) {
    const place = placeOf(path, language);
    if (place === undefined) continue;
    const read = path.endsWith('.html') ? readable(files, plain(folded, path, place, text)) : text;
    out.set(place, unlisted(path, read));
    if (place !== path) folded.from.set(place, path);
  }
}

function fold(files: Files): Files {
  const out = new Map<string, string>();
  const maps = { from: new Map(), lines: new Map(), states: new Map(), pages: new Map() };
  const folded: Folded = { source: files, ...maps, samples: new Map(), cuts: new Map() };
  readFiles(files, out, folded);
  const entries: Record<string, unknown> = {};
  for (const screen of screenFolders(files)) {
    const states = statesOf(files, screen);
    const { text, lines } = unionOf(files, screen, states);
    out.set(`screens/${screen}.html`, readable(files, text));
    folded.lines.set(screen, lines);
    folded.states.set(screen, states);
    entries[screen] = entryOf(files, screen, states);
  }
  // What the screens' own files say, as one for whatever asks about all of them.
  out.set('states.json', JSON.stringify({ screens: inOrder(files, entries) }));
  folds.set(out, folded);
  return out;
}

/** The design with every screen as one file: its markup holds each part its states show, once. */
export function flatOf(files: Files): Files {
  const known = flats.get(files);
  if (known) return known;
  // One already read has `states.json`, which no design's own files do. What is read as written
  // stays in a screen's folder, and says nothing of that.
  const unread =
    (files.has('design.json') && !files.has('states.json')) ||
    [...files.keys()].some((path) => /^screens\/[^/]+\//.test(path) && !AS_WRITTEN.test(path));
  const flat = unread ? fold(files) : files;
  flats.set(files, flat);
  return flat;
}

/** A line of a flat file as a line of the file it was read from, which may hold a sample above it. */
function asWritten(folded: Folded | undefined, path: string, line: number | undefined): { line?: number } {
  if (line === undefined) return {};
  const cuts = folded?.cuts.get(path);
  return { line: cuts ? writtenLine(cuts, line) : line };
}

/** Where a line of the flat design was written. */
export function writtenAt(flat: Files, path: string, line?: number): { path: string; line?: number } {
  const folded = folds.get(flat);
  const screen = /^screens\/(.+)\.html$/.exec(path)?.[1] ?? '';
  const lines = folded?.lines.get(screen);
  if (lines) return (line === undefined ? undefined : lines[line - 1]) ?? { path: `screens/${screen}/index.html` };
  return { path: folded?.from.get(path) ?? path, ...asWritten(folded, path, line) };
}

/** The samples of a design's components, by name, which only their own pages draw. */
export const samplesOf = (flat: Files): ReadonlyMap<string, Sample> => folds.get(flat)?.samples ?? new Map();

/** The states of a screen kept as a folder; undefined for any other. */
export const folderStates = (flat: Files, screen: string) => folds.get(flat)?.states.get(screen);

/** The markup of one state of a folder screen; undefined for any other screen, drawn from its one file. */
export function pageOf(flat: Files, screen: string, state: string): string | undefined {
  const folded = folds.get(flat);
  const states = folded?.states.get(screen);
  if (!folded || !states) return undefined;
  return pageShowing(folded, screen, (states.find((s) => s.id === state) ?? states[0])?.show ?? {});
}

function pageShowing(folded: Folded, screen: string, show: FolderState['show']): string {
  const key = JSON.stringify([screen, show]);
  const page = folded.pages.get(key) ?? readable(folded.source, partsIn(folded.source, screen, show).text);
  folded.pages.set(key, page);
  return page;
}

/** A state with others laid over it (docs/system/designs.md#prototype): what it opens, its page and the
    data it reads; undefined where the screen lacks one of them. */
export function laidPage(
  flat: Files,
  { screen, state, over }: { screen: string; state: string; over: readonly string[] },
): { open: string | null; html: string; data: string[] } | undefined {
  const folded = folds.get(flat);
  const [under, ...others] = [state, ...over].map((id) =>
    folded?.states.get(screen)?.find((candidate) => candidate.id === id),
  );
  if (!folded || !under || others.includes(undefined)) return undefined;
  const { open, show, data } = laidOver(under, others as FolderState[]);
  return { open, html: pageShowing(folded, screen, show), data };
}

/** Whether the screen's first state says nothing of its own. */
export function startsPlain(flat: Files, screen: string): boolean {
  const states = folderStates(flat, screen);
  const first = states?.find((s) => s.open === null) ?? states?.[0];
  return first !== undefined && saysNothing(first);
}

/** The `data-id`s that the state's own files write. */
export function idsShown(files: Files, screen: string, { show }: FolderState): Set<string> {
  return new Set(partsIn(files, screen, show).files.flatMap((path) => idsIn(files.get(path) ?? '')));
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One content over another: objects merge, anything else replaces, and null takes a key away. */
function over(under: Json, top: Json): Json {
  const out = { ...under };
  for (const [key, value] of Object.entries(top)) {
    const below = out[key];
    if (value === null) delete out[key];
    else out[key] = isObject(value) ? over(isObject(below) ? below : {}, value) : value;
  }
  return out;
}

/** The later over the earlier. */
export const mergeContent = (layers: readonly unknown[]): Json =>
  layers.reduce<Json>((under, top) => (isObject(top) ? over(under, top) : under), {});

/** The files a screen's content is read from in a profile, the later over the earlier. */
export function contentFiles(flat: Files, screen: string, profile: string, data: readonly string[] = []): string[] {
  const own = `fixtures/${profile}.json`;
  const layers = [COMMON, wordsOf(screen), own, ...['default', ...data].map((name) => dataOf(screen, name))];
  return layers.filter((path) => flat.has(path));
}

/** The content of a screen in a profile, for a state's own `data`; undefined when it has no file.
    `read` may answer from what was read before. */
export function contentOf(
  flat: Files,
  { screen, profile, data }: { screen: string; profile: string; data?: readonly string[] },
  read: (path: string) => unknown = (path) => readJson(flat.get(path)),
): unknown {
  const paths = contentFiles(flat, screen, profile, data);
  if (paths.length === 1) return read(paths[0] as string) ?? undefined;
  return mergeContent(paths.map(read));
}

/** Whether a content file is read by this screen: another folder's layers are not. */
export const isContentFor = (path: string, screen: string): boolean => {
  const owner = /^fixtures\/([a-z0-9-]*)~/.exec(path)?.[1];
  return owner === undefined || owner === '' || owner === screen;
};

/** The lists of data files the screen's states read, each once; one empty list for a flat screen. */
export function dataLists(flat: Files, screen: string): string[][] {
  const screens = readJson(flat.get('states.json'))?.screens as Record<string, { states?: { data?: string[] }[] }>;
  const lists = (screens[screen]?.states ?? []).map((s) => JSON.stringify(s.data ?? []));
  return [...new Set(lists)].map((list) => JSON.parse(list) as string[]);
}
