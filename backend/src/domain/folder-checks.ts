/* What the files of screens kept as folders must hold: the parts, data, layouts and pictures they name
   are there and are used, ids are one screen's own, and markup holds structure only
   (docs/system/designs.md#screens-as-folders). The files have passed the other checks. Pure. */
import {
  deepestPart,
  type Files,
  type FolderState,
  idsIn,
  OWN_COMPONENT,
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

const isComponent = (path: string) => /^(components|patterns|layouts)\//.test(path) || OWN_COMPONENT.test(path);

/** Components, patterns and layouts share one set of names, since a use says no folder. */
function nameProblems(files: Files, say: Say) {
  const held = new Map<string, string>();
  for (const path of [...files.keys()].filter(isComponent).sort()) {
    const other = held.get(nameOf(path));
    if (other) say(path, undefined, `has the name of ${other}; component, pattern and layout names are unique`);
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
    say(
      path,
      el.line,
      `holds the text “${el.text.slice(0, 40)}”; put it in locales/ or data/ and name it with data-text`,
    );
  for (const name of READ)
    if (el.attrs.get(name)?.trim())
      say(path, el.line, `has ${name} written out; put it in locales/ and write data-attr-${name}`);
  if (el.attrs.has('style')) say(path, el.line, 'has a style attribute; use a class, or data-vars for positions');
  if (/^data:/i.test(el.attrs.get('src') ?? '')) say(path, el.line, 'holds a picture; put it in assets/');
  for (const [name, value] of el.attrs)
    if (byState(name, value))
      say(path, el.line, `has ${name}="state:…"; let the screen's states.json show another part or read other data`);
}

const slotName = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** A place a state's part goes, in a screen's own files. */
function partProblem(path: string, el: Element, say: Say) {
  const name = el.attrs.get('name');
  const part = path.startsWith('screens/') && !OWN_COMPONENT.test(path);
  if (el.tag !== 'slot' || !part || name === undefined) return;
  if (!slotName.test(name)) say(path, el.line, 'has <slot> without a name such as panel');
  else if (el.children.length > 0 || el.text) say(path, el.line, 'has <slot> with content, which would not be drawn');
}

/** What each markup file says by itself; answers the pictures they show. */
function* markupProblems(files: Files, reading: Reading, say: Say): Generator<void, Set<string>> {
  const shown = new Set<string>();
  for (const [path, text] of files) {
    if (!path.endsWith('.html')) continue;
    const clean = /^(layouts\/|screens\/[^/]+\/)/.test(path) && !OWN_COMPONENT.test(path);
    for (const el of reading.parse(text)) {
      if (clean && el.tag !== 'style') writtenProblems(path, el, say);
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

/** Which files place each component, by its name. */
function placedBy(files: Files): Map<string, string[]> {
  const by = new Map<string, string[]>();
  for (const [path, text] of files) {
    if (!path.endsWith('.html')) continue;
    for (const [, name = ''] of text.matchAll(/<ui-([a-z0-9-]+)(?=[\s/>])/g))
      by.set(name, [...(by.get(name) ?? []), path]);
  }
  return by;
}

/** A component is what patterns are made of, so it places none. */
function patternProblems(files: Files, say: Say) {
  const by = placedBy(files);
  for (const path of files.keys()) {
    if (!path.startsWith('patterns/')) continue;
    for (const user of by.get(nameOf(path)) ?? [])
      if (user.startsWith('components/'))
        say(user, undefined, `places <ui-${nameOf(path)}>, a pattern: ${path}; a component may not use a pattern`);
  }
}

/** A screen's own component is placed by that screen's files, and by some of them. */
function ownProblems(files: Files, say: Say) {
  const by = placedBy(files);
  for (const path of files.keys()) {
    const [, screen] = OWN_COMPONENT.exec(path) ?? [];
    if (screen === undefined) continue;
    const users = (by.get(nameOf(path)) ?? []).filter((user) => user !== path);
    if (users.length === 0) say(path, undefined, 'is used by nothing on the screen');
    for (const user of users)
      if (!user.startsWith(`screens/${screen}/`))
        say(user, undefined, `places <ui-${nameOf(path)}>, which is screen ${screen}'s own: ${path}`);
  }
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
  return placed ? undefined : `and nothing it shows has that <slot>, at most ${deepestPart} deep`;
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
  for (const file of ['index.html', 'states.json'])
    if (!files.has(folder + file)) say(folder + file, undefined, 'is missing');
  const ids = idProblems(
    files,
    paths.filter((p) => p.endsWith('.html') && !OWN_COMPONENT.test(p)),
    say,
  );
  const used = new Set(
    ['index.html', 'states.json', 'interactions.json', 'data/default.json'].map((file) => folder + file),
  );
  const at = { files, screen, ids, drawn: reading.parts(screen).ids };
  for (const state of statesOf(files, screen)) for (const path of stateProblems(at, state, say)) used.add(path);
  for (const path of paths)
    if (!used.has(path) && !OWN_COMPONENT.test(path)) say(path, undefined, 'is used by no state of the screen');
}

export function* folderProblems(
  { files, reading }: { files: Files; reading: Reading },
  problems: DesignProblem[],
): Generator<void, void> {
  const say: Say = (path, line, message) => {
    if (problems.length < 50) problems.push({ path, message, ...(line !== undefined && { line }) });
  };
  nameProblems(files, say);
  ownProblems(files, say);
  patternProblems(files, say);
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
