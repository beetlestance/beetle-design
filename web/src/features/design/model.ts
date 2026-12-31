/* One version of a design, parsed from its files. design.json, tokens.json and each screen's states.json are
   checked against their contracts; an invalid file is named, never drawn around. */
import {
  checkDesignFile,
  checkDesignFlows,
  checkDesignInteractions,
  checkDesignScreenInteractions,
  checkDesignScreenStates,
  checkDesignTokens,
  type Check,
  type DesignFile,
  type DesignFilesResponse,
  type DesignStates,
  type DesignTokens,
} from '@beetle-design/contracts';
import { flatOf, startsPlain } from '@beetle-design/contracts/folders';
import { EARLIER_FORMAT, inEarlierFormat } from '@beetle-design/contracts/attributes';
import {
  ALL_FILE,
  interactionsOf,
  type Actor,
  type Flow,
  type Interactions,
} from '@beetle-design/contracts/interactions';
import { contentAt, foldersOf, htmlOf, isLayer, laidPageOf, type Folders } from './folders.js';
import { samplesOf } from '@beetle-design/contracts/folders';
import type { Sample } from '@beetle-design/contracts/sample';
import type { Condition, LoadPayload } from '../../../frame/protocol.js';
import type { LargestText } from './textSize.js';

export type { Actor, Flow };

export interface StateDef {
  id: string;
  /** The data-id its start condition opens; null for none. */
  open: string | null;
}

export interface ScreenDef {
  id: string;
  title: string;
  /** Where the screen is listed (its states.json); screens of one group stand together. */
  group?: string | undefined;
  profiles: string[];
  states: StateDef[];
  /** Its first state says nothing of its own. */
  plain?: boolean;
}

export interface Design {
  versionId: string;
  /** The project whose results are kept for it (results.ts). */
  project?: string;
  direction?: string;
  /** The project's largest text, when it is not 200 (textSize.ts). */
  largestText?: LargestText;
  file: DesignFile;
  screens: ScreenDef[];
  tokens: LoadPayload['tokens'];
  css: string;
  /** `styles/motion.css`, which `css` holds too. */
  motion: string;
  schema: Record<string, unknown>;
  components: Record<string, string>;
  /** Of the components' pages as the checks have them (boards.ts): each page's content. */
  boards?: Record<string, { component: string; fixture: Record<string, unknown>; kinds: string[] }>;
  /** By component, what only its own page draws it from. */
  samples: Record<string, Sample>;
  html: Record<string, string>;
  fixtures: Record<string, Record<string, unknown>>;
  /** Of the screens kept as folders. */
  folders?: Folders;
  flows: Flow[];
  actors: Actor[];
  /** Where every press leads: the interactions.json files. */
  interactions: Interactions;
}

export interface FileProblem {
  file: string;
  message: string;
}

export type ParsedDesign = { ok: true; design: Design } | { ok: false; problems: FileProblem[] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const asObject: Check<Record<string, unknown>> = (value) =>
  isRecord(value) ? { ok: true, value } : { ok: false, errors: ['/ must be an object'] };

type Files = ReadonlyMap<string, string>;

/** A JSON file's checked value; a problem is recorded and undefined answered. */
function read<T>(files: Files, path: string, check: Check<T>, problems: FileProblem[]): T | undefined {
  const text = files.get(path);
  if (text === undefined) {
    problems.push({ file: path, message: 'The file does not exist.' });
    return undefined;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    problems.push({ file: path, message: `Not valid JSON: ${(error as Error).message}` });
    return undefined;
  }
  const checked = check(value);
  if (checked.ok) return checked.value;
  problems.push({ file: path, message: checked.errors.slice(0, 3).join('; ') });
  return undefined;
}

/** `folder/<name>.<ext>` files as name → text, in path order. */
function folder(files: Files, prefix: string, extension: string): Record<string, string> {
  const paths = [...files.keys()].filter((p) => p.startsWith(prefix) && p.endsWith(extension)).sort();
  return Object.fromEntries(paths.map((p) => [p.slice(prefix.length, -extension.length), files.get(p) as string]));
}

export function titleOf(id: string): string {
  const words = id.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const stateName = (id: string) => id.replaceAll('-', ' ');

function screensOf(states: DesignStates): ScreenDef[] {
  const screens = Object.entries(states.screens).map(([id, screen]) => ({
    id,
    title: titleOf(id),
    group: screen.group,
    profiles: [...screen.profiles],
    states: screen.states.map((s) => ({ id: s.id, open: s.start?.open ?? null })),
  }));
  return together(screens);
}

/** What stands under a component or a Stylesheet page where a design has no screen: it gives the
    drawing its state and profiles, and is in no list. */
const noScreen = ({ file }: Pick<Design, 'file'>): ScreenDef => ({
  id: '',
  title: '',
  profiles: file.profiles.map((p) => p.id),
  states: [{ id: 'default', open: null }],
});

/** The screen of this id, else the one the design opens on: its entry, else its first. */
export function screenUnder(design: Pick<Design, 'file' | 'screens'>, id?: string): ScreenDef {
  const find = (screen: string | undefined) => design.screens.find((s) => s.id === screen);
  return find(id) ?? find(design.file.entry) ?? design.screens[0] ?? noScreen(design);
}

/** The design's order, with each group's screens brought to where its first one stands, so that
    every view walks them as the panel lists them. */
function together(screens: ScreenDef[]): ScreenDef[] {
  const places = new Map<string, number>();
  const place = screens.map(({ group }, at) => {
    if (group === undefined) return at;
    const first = places.get(group) ?? at;
    places.set(group, first);
    return first;
  });
  return screens
    .map((screen, at) => ({ screen, at: place[at] as number }))
    .sort((a, b) => a.at - b.at)
    .map(({ screen }) => screen);
}

/** Where the screens' presses lead, each file checked as it was written. */
function readInteractions(source: Files, problems: FileProblem[]): Interactions {
  if (source.has(ALL_FILE)) read(source, ALL_FILE, checkDesignInteractions, problems);
  for (const path of source.keys())
    if (/^screens\/[^/]+\/interactions\.json$/.test(path)) read(source, path, checkDesignScreenInteractions, problems);
  return interactionsOf(source);
}

/** The screens' own states.json files, each checked as it was written, and the list made of them. */
function readStates(source: Files, files: Files, problems: FileProblem[]) {
  if (files === source) return undefined;
  const known = problems.length;
  for (const path of source.keys())
    if (/^screens\/[^/]+\/states\.json$/.test(path)) read(source, path, checkDesignScreenStates, problems);
  // Made from what was just checked.
  return problems.length > known ? undefined : (JSON.parse(files.get('states.json') ?? '{}') as DesignStates);
}

const tokensOf = (tokens: DesignTokens): LoadPayload['tokens'] => ({
  all: tokens.all as Record<string, string>,
  skins: tokens.skins as Record<string, Record<string, string>>,
});

function fixturesOf(files: Files, problems: FileProblem[]): Design['fixtures'] {
  const names = Object.keys(folder(files, 'fixtures/', '.json')).filter((n) => !isLayer(`fixtures/${n}`));
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = read(files, `fixtures/${name}.json`, asObject, problems);
      return value ? [[name, value]] : [];
    }),
  );
}

/** flows.json's ways through and who takes them; a design need not have any. */
function waysOf(files: Files, problems: FileProblem[]): Pick<Design, 'flows' | 'actors'> {
  const written = files.has('flows.json') ? read(files, 'flows.json', checkDesignFlows, problems) : undefined;
  return {
    flows: [...((written?.flows ?? []) as readonly Flow[])],
    actors: [...((written?.actors ?? []) as readonly Actor[])],
  };
}

/** The files as they were saved, by the design's own components: Checks names files and lines. */
const sources = new WeakMap<Design['components'], Files>();
export const sourceOf = ({ components }: Design): Files | undefined => sources.get(components);
/** For a design that crossed into another page as data: the files do not cross with it. */
export const keepSources = ({ components }: Design, files: Files) => void sources.set(components, files);

export function parseDesign(answer: DesignFilesResponse): ParsedDesign {
  const earlier = answer.files.find(inEarlierFormat);
  if (earlier) return { ok: false, problems: [{ file: earlier.path, message: EARLIER_FORMAT }] };
  return parseFiles(answer);
}

function parseFiles(answer: DesignFilesResponse): ParsedDesign {
  const source: Files = new Map(answer.files.map((f) => [f.path, f.text]));
  const files = flatOf(source);
  const problems: FileProblem[] = [];
  const file = read(files, 'design.json', checkDesignFile, problems);
  const tokens = read(files, 'tokens.json', checkDesignTokens, problems);
  const states = readStates(source, files, problems);
  const schema = read(files, 'content.schema.json', asObject, problems);
  const fixtures = fixturesOf(files, problems);
  const screens = (states ? screensOf(states) : []).map((s) => ({ ...s, plain: startsPlain(files, s.id) }));
  const folders = foldersOf(source, files, screens, problems);
  const interactions = readInteractions(source, problems);
  if (!file || !tokens || !schema || problems.length > 0) return { ok: false, problems };
  const design: Design = {
    versionId: answer.version.id,
    file,
    screens,
    tokens: tokensOf(tokens),
    css: Object.values(folder(files, 'styles/', '.css')).join('\n'),
    motion: files.get('styles/motion.css') ?? '',
    schema,
    components: folder(files, 'components/', '.html'),
    samples: Object.fromEntries(samplesOf(files)),
    html: folder(files, 'screens/', '.html'),
    fixtures,
    ...(folders && { folders }),
    ...waysOf(files, problems),
    interactions,
  };
  sources.set(design.components, source);
  return { ok: true, design };
}

export interface Look {
  screen: ScreenDef;
  state: StateDef;
  profile: string;
  skin: string;
  run?: boolean;
  /** The states laid over it by presses, in Play (laid.ts). */
  over?: readonly string[] | undefined;
  /** A press reports the element under it. */
  pin?: boolean;
  inspect?: boolean;
  /** Content shown instead of the profile's: a set's, or a finding's. Drawn as it is: it was made over
      what the state reads. */
  fixture?: Record<string, unknown> | undefined;
  /** Larger text, or right to left. */
  conditions?: Condition[] | undefined;
}

const stateCondition = /data-(when|mark-[a-z0-9-]+)\s*=\s*["']?state:/;

/** By design, then by screen: every component is searched, and a Matrix asks for each cell. */
const asked = new WeakMap<Design, Map<string, boolean>>();

function asksState(design: Design, screen: string, html: string): boolean {
  const screens = asked.get(design) ?? new Map<string, boolean>();
  asked.set(design, screens);
  const asks = screens.get(screen) ?? [html, ...Object.values(design.components)].some((s) => stateCondition.test(s));
  screens.set(screen, asks);
  return asks;
}

/** The page and content of the look's state; with others laid over it, put together from the files as
    they were saved. */
function shownOf(design: Design, look: Look) {
  const { screen, state, profile, over = [] } = look;
  const source = over.length > 0 ? sourceOf(design) : undefined;
  const laid = source && laidPageOf(design, flatOf(source), { screen: screen.id, state: state.id, over }, profile);
  if (laid) return { html: laid.html, fixture: look.fixture ?? laid.fixture, open: laid.open, over: [...over] };
  const fixture = look.fixture ?? contentAt(design, screen.id, profile, state.id);
  return { html: htmlOf(design, screen.id, state.id), fixture, open: state.open };
}

/** What a frame is asked to draw, or why this combination cannot be drawn. */
export type Drawing = { ok: true; payload: Omit<LoadPayload, 'key'> } | { ok: false; reason: string };

export function drawingOf(design: Design, look: Look): Drawing {
  const { screen, state, profile, skin, run = false, pin = false, conditions } = look;
  const inspecting = look.inspect ? { inspect: true } : {};
  const { html, fixture, open, ...laid } = shownOf(design, look);
  if (html === undefined) return { ok: false, reason: `screens/${screen.id}.html does not exist` };
  if (!fixture) return { ok: false, reason: `fixtures/${profile}.json does not exist` };
  return {
    ok: true,
    payload: {
      skin,
      tokens: design.tokens,
      css: design.css,
      schema: design.schema,
      components: design.components,
      screen: html,
      screenPath: `screens/${screen.id}.html`,
      fixture,
      open,
      // Only where markup asks for it: opening a menu in Run mode else draws nothing anew.
      ...(asksState(design, screen.id, html) ? { state: state.id } : {}),
      ...laid,
      run,
      pin,
      ...inspecting,
      ...(conditions ? { conditions } : {}),
    },
  };
}
