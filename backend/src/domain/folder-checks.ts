/* What the files of screens kept as folders must hold: the parts, data, layouts and pictures they name
   are there and are used, ids are one screen's own, and markup holds structure only
   (docs/system/designs.md#screens-as-folders). The files have passed the other checks. Pure. */
import {
  deepestPart,
  type Files,
  type FolderState,
  idsIn,
  partPath,
  partsIn,
  placesIn,
  screenFolders,
  statesOf,
} from '@beetle-design/contracts/folder-files';
import type { Element } from './design-html.js';
import type { Reading } from './design-reading.js';
import type { DesignProblem } from './design.js';

type Say = (path: string, line: number | undefined, message: string) => void;

const lineOf = (text: string, said: string) => {
  const at = text.indexOf(said);
  return at < 0 ? undefined : text.slice(0, at).split('\n').length;
};

const nameOf = (path: string) => /([^/]+)\.html$/.exec(path)?.[1] ?? '';

/** Components and layouts share one set of names, since a use says no folder. */
function nameProblems(files: Files, say: Say) {
  const held = new Map<string, string>();
  for (const path of [...files.keys()].filter((p) => /^(components|layouts)\//.test(p)).sort()) {
    const other = held.get(nameOf(path));
    if (other) say(path, undefined, `has the name of ${other}; component and layout names are unique`);
    held.set(nameOf(path), path);
  }
}

/** What people read is content, wherever it is written. */
const READ = ['alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'aria-valuetext'];

const byState = (name: string, value: string) =>
  (name === 'data-when' || name.startsWith('data-mark-')) && value.startsWith('state:');

/** Words, looks and pictures written into the structure. */
function writtenProblems(path: string, el: Element, say: Say) {
  if (el.text)
    say(path, el.line, `holds the text “${el.text.slice(0, 40)}”; put it in locales/ or data/ and name it with data-k`);
  for (const name of READ)
    if (el.attrs.get(name)?.trim())
      say(path, el.line, `has ${name} written out; put it in locales/ and write data-attr-${name}`);
  if (el.attrs.has('style')) say(path, el.line, 'has a style attribute; use a class, or data-vars for positions');
  if (/^data:/i.test(el.attrs.get('src') ?? '')) say(path, el.line, 'holds a picture; put it in assets/');
  for (const [name, value] of el.attrs)
    if (byState(name, value))
      say(path, el.line, `has ${name}="state:…"; let the screen's states.json show another part or read other data`);
}

function layoutProblem(files: Files, path: string, el: Element, say: Say) {
  const layout = el.tag === 'bd-use' ? el.attrs.get('layout') : undefined;
  if (layout === undefined) return;
  if (el.attrs.has('name')) say(path, el.line, 'has both name and layout on a bd-use; write one');
  else if (!files.has(`layouts/${layout}.html`)) say(path, el.line, `places layout "${layout}", which has no file`);
}

function partProblem(path: string, el: Element, say: Say) {
  if (el.tag !== 'bd-part') return;
  if (!/^screens\/[^/]+\//.test(path))
    say(path, el.line, 'has <bd-part>, which only the files of a screen’s folder fill');
  else if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(el.attrs.get('name') ?? ''))
    say(path, el.line, 'has <bd-part> without a name');
  else if (el.children.length > 0) say(path, el.line, 'has <bd-part> with content, which would not be drawn');
}

/** What each markup file says by itself; answers the pictures they show. */
function* markupProblems(files: Files, reading: Reading, say: Say): Generator<void, Set<string>> {
  const shown = new Set<string>();
  for (const [path, text] of files) {
    if (!path.endsWith('.html')) continue;
    const clean = /^(layouts\/|screens\/[^/]+\/)/.test(path);
    for (const el of reading.parse(text)) {
      if (clean && el.tag !== 'style') writtenProblems(path, el, say);
      layoutProblem(files, path, el, say);
      partProblem(path, el, say);
      const src = el.attrs.get('src') ?? '';
      if (!src.startsWith('assets/')) continue;
      shown.add(src);
      if (!files.has(src)) say(path, el.line, `shows ${src}, which has no file`);
    }
    yield;
  }
  return shown;
}

function idProblems(files: Files, paths: readonly string[], say: Say) {
  const held = new Map<string, string>();
  for (const path of paths)
    for (const id of idsIn(files.get(path) ?? '')) {
      const other = held.get(id);
      if (other !== undefined && other !== path)
        say(
          path,
          lineOf(files.get(path) ?? '', `data-id="${id}"`),
          `repeats data-id "${id}" of ${other}; a screen's ids are unique in its folder`,
        );
      else held.set(id, path);
    }
  return held;
}

interface Screen {
  files: Files;
  screen: string;
  /** By `data-id`, the file of the folder that writes it. */
  ids: ReadonlyMap<string, string>;
  /** What the screen's components may be opened by. */
  drawn: ReadonlySet<string>;
}

const partSaid = (there: boolean, placed: boolean) => {
  if (!there) return 'which has no file';
  return placed ? undefined : `and nothing it shows has that <bd-part>, at most ${deepestPart} deep`;
};

/** Whether the element is one the state shows: written in a file it uses, or else a component's. */
function reached(open: string, files: readonly string[], { ids, drawn }: Pick<Screen, 'ids' | 'drawn'>): boolean {
  const holder = ids.get(open.split('/')[0] ?? '');
  return holder ? files.includes(holder) : drawn.has(open);
}

/** One state's parts, data and opening; answers the files it uses. */
function stateProblems({ files, screen, ids, drawn }: Screen, state: FolderState, say: Say): string[] {
  const path = `screens/${screen}/states.json`;
  const line = lineOf(files.get(path) ?? '', `"${state.id}"`);
  const shown = partsIn(files, screen, state.show);
  const places = new Set(shown.files.flatMap((file) => placesIn(files.get(file) ?? '').map((p) => p.name)));
  const about = (message: string) => say(path, line, `state ${state.id} ${message}`);
  for (const [place, part] of Object.entries(state.show)) {
    const problem = part ? partSaid(files.has(partPath(screen, part)), places.has(place)) : undefined;
    if (problem) about(`shows ${part} in "${place}", ${problem}`);
  }
  const data = state.data.map((name) => `screens/${screen}/data/${name}.json`);
  for (const file of data) if (!files.has(file)) about(`reads ${file}, which has no file`);
  if (state.open !== null && !reached(state.open, shown.files, { ids, drawn }))
    about(`opens "${state.open}", which nothing it shows has`);
  return [...shown.files, ...data];
}

function screenProblems(files: Files, reading: Reading, screen: string, say: Say) {
  const folder = `screens/${screen}/`;
  const paths = [...files.keys()].filter((path) => path.startsWith(folder));
  if (files.has(`screens/${screen}.html`)) say(folder, undefined, `is beside screens/${screen}.html; keep one of them`);
  for (const file of ['index.html', 'states.json'])
    if (!files.has(folder + file)) say(folder + file, undefined, 'is missing');
  const ids = idProblems(
    files,
    paths.filter((p) => p.endsWith('.html')),
    say,
  );
  const used = new Set([`${folder}index.html`, `${folder}states.json`, `${folder}data/default.json`]);
  const at = { files, screen, ids, drawn: reading.parts(screen).ids };
  for (const state of statesOf(files, screen)) for (const path of stateProblems(at, state, say)) used.add(path);
  for (const path of paths) if (!used.has(path)) say(path, undefined, 'is used by no state of the screen');
}

export function* folderProblems(
  { files, reading }: { files: Files; reading: Reading },
  problems: DesignProblem[],
): Generator<void, void> {
  const say: Say = (path, line, message) => {
    if (problems.length < 50) problems.push({ path, message, ...(line !== undefined && { line }) });
  };
  nameProblems(files, say);
  const shown = yield* markupProblems(files, reading, say);
  const screens = screenFolders(files);
  for (const screen of screens) {
    screenProblems(files, reading, screen, say);
    yield;
  }
  for (const path of files.keys()) {
    if (path.startsWith('assets/') && !shown.has(path)) say(path, undefined, 'is shown by nothing');
    const words = /^locales\/[^/]+\/(.+)\.json$/.exec(path)?.[1];
    if (words !== undefined && words !== 'common' && !screens.includes(words))
      say(path, undefined, `holds the words of screen ${words}, which has no folder`);
  }
}
