/* Where a press goes (`data-go`, `data-move`), design.json's `move` and flows.json: every screen,
   state and motion named must be there, also those the content gives (`data-attr-data-go`), in every
   fixture a screen is designed for. The files have passed the other checks. Pure. */
import { checkDesignFlows, type DesignFlows, type DesignStates } from '@beetle-design/contracts';
import { fillValueProblem, PROP_PREFIX } from '@beetle-design/contracts/attributes';
import { BACK, targetOf } from '@beetle-design/contracts/links';
import type { Element } from './design-html.js';
import type { Reading } from './design-reading.js';
import type { DesignProblem, DesignText } from './design.js';
import type { Files, Parts } from './handoff-parts.js';
import { motionNames, MOTIONS_FILE } from './motions.js';
import { valuesOf, type Content } from './row-values.js';

export const FLOWS_FILE = 'flows.json';

type Say = (path: string, line: number | undefined, message: string) => void;

/** What a link may name. */
interface Known {
  states: Map<string, string[]>;
  motions: Set<string>;
  /** By screen, the content sets it is designed for. */
  profiles: Map<string, string[]>;
}

function knownIn(files: Files): Known {
  const { screens } = JSON.parse(files.get('states.json') ?? '{}') as DesignStates;
  return {
    states: new Map(Object.entries(screens).map(([id, screen]) => [id, screen.states.map((s) => s.id)])),
    motions: new Set(motionNames(files)),
    profiles: new Map(Object.entries(screens).map(([id, screen]) => [id, [...screen.profiles]])),
  };
}

/** Why a screen or screen.state is not one of the design's. */
function targetProblem(written: string, { states }: Known): string | undefined {
  const target = targetOf(written);
  if (!target) return 'which is not a screen or screen.state';
  const has = states.get(target.screen);
  if (!has) return `but there is no screen "${target.screen}"`;
  if (target.state !== undefined && !has.includes(target.state))
    return `but screen "${target.screen}" has no state "${target.state}"`;
  return undefined;
}

function valueProblem(name: string, value: string, known: Known): string | undefined {
  if (name === 'data-move')
    return known.motions.has(value) ? undefined : `but ${MOTIONS_FILE} has no motion "${value}"`;
  if (name === 'data-go') return value === BACK ? undefined : targetProblem(value, known);
  const problem = fillValueProblem(name, value);
  return problem && `which ${problem}`;
}

/** What the content gives a press or `maxlength`: none for no value or empty text. */
function contentProblem(name: string, value: unknown, known: Known): string | undefined {
  // A key that is not there is the drawing's to say, as for any other.
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' && typeof value !== 'number') return `which is not text`;
  const text = String(value);
  const problem = fillValueProblem(name, text);
  if (problem) return `which ${problem}`;
  return name === 'data-go' || name === 'data-move' ? valueProblem(name, text, known) : undefined;
}

const undrawn = new Set(['bd-use', 'bd-slot', 'template']);

/** What one screen takes from content, in each of its content sets. */
function fedProblems(
  { fed }: Pick<Parts, 'fed'>,
  contents: readonly [string, Content][],
  { known, say, seen }: { known: Known; say: Say; seen: Set<string> },
) {
  for (const { file, line, name, read } of fed)
    for (const [profile, content] of contents) {
      const key = `${file} ${line} ${name} ${profile} ${JSON.stringify(read)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const value of valuesOf(content, read)) {
        const problem = contentProblem(name, value, known);
        if (!problem) continue;
        const given = String(JSON.stringify(value)).slice(0, 80);
        say(
          file,
          line,
          `takes ${name} from "${read.key}", and fixtures/${profile}.json has ${given} there, ${problem}`,
        );
        break;
      }
    }
}

const movesNowhere = ({ attrs }: Element) =>
  attrs.has('data-move') && !attrs.has('data-go') && !attrs.has('data-attr-data-go');

/** What is written on one element, but for what its use says (`prop:`). */
function elementProblems(path: string, el: Element, known: Known, say: Say) {
  if (movesNowhere(el)) say(path, el.line, 'has data-move without data-go, so nothing would move');
  for (const name of ['data-go', 'data-move']) {
    const value = el.attrs.get(name);
    if (value === undefined) continue;
    const fromUse = value.startsWith(PROP_PREFIX);
    if (undrawn.has(el.tag)) say(path, el.line, `has ${name} on <${el.tag}>, which is not drawn; put it on an element`);
    else if (fromUse && path.startsWith('screens/'))
      say(path, el.line, `has ${name}="${value}"; only a component has a use to read`);
    else if (!fromUse) {
      const problem = valueProblem(name, value, known);
      if (problem) say(path, el.line, `has ${name}="${value}", ${problem}`);
    }
  }
}

function* markupProblems(
  files: Files,
  { known, reading }: { known: Known; reading: Reading },
  say: Say,
): Generator<void, void> {
  for (const [path, text] of files) {
    if (!path.endsWith('.html')) continue;
    for (const el of reading.parse(text)) elementProblems(path, el, known, say);
    yield;
  }
  const seen = new Set<string>();
  const json = (path: string) => JSON.parse(files.get(path) ?? 'null') as unknown;
  // Read once, and only when some screen takes a link from content.
  const read = new Map<string, Content>();
  const contentOf = (profile: string) => {
    const found = read.get(profile) ?? {
      fixture: json(`fixtures/${profile}.json`),
      schema: json('content.schema.json'),
    };
    read.set(profile, found);
    return found;
  };
  for (const screen of known.states.keys()) {
    const parts = reading.parts(screen);
    if (parts.fed.length) {
      const contents = (known.profiles.get(screen) ?? []).map((p): [string, Content] => [p, contentOf(p)]);
      fedProblems(parts, contents, { known, say, seen });
    }
    for (const { file, line, name, value } of parts.links) {
      const key = `${file} ${line} ${name} ${value}`;
      const problem = seen.has(key) ? undefined : valueProblem(name, value, known);
      seen.add(key);
      if (problem) say(file, line, `gives a component ${name}="${value}", ${problem}`);
    }
    yield;
  }
}

/** The line a JSON file first says a text on. */
const lineOf = (text: string, said: string) => {
  const at = text.indexOf(JSON.stringify(said));
  return at < 0 ? undefined : text.slice(0, at).split('\n').length;
};

/** flows.json as written; nothing when there is none. */
export function flowsOf(files: Files): DesignFlows['flows'] {
  try {
    const checked = checkDesignFlows(JSON.parse(files.get(FLOWS_FILE) ?? '{"flows":[]}'));
    return checked.ok ? [...checked.value.flows] : [];
  } catch {
    return [];
  }
}

function flowProblems(files: Files, known: Known, say: Say) {
  const text = files.get(FLOWS_FILE);
  if (text === undefined) return;
  let checked;
  try {
    checked = checkDesignFlows(JSON.parse(text));
  } catch {
    return say(FLOWS_FILE, undefined, 'is not valid JSON');
  }
  if (!checked.ok) return checked.errors.slice(0, 5).forEach((error) => say(FLOWS_FILE, undefined, error));
  const ids = new Set<string>();
  for (const { id, start } of checked.value.flows) {
    if (ids.has(id)) say(FLOWS_FILE, lineOf(text, id), `repeats flow "${id}"`);
    ids.add(id);
    const problem = targetProblem(start, known);
    if (problem) say(FLOWS_FILE, lineOf(text, start), `starts flow "${id}" at "${start}", ${problem}`);
  }
}

export function* linkProblems(
  texts: readonly DesignText[],
  problems: DesignProblem[],
  reading: Reading,
): Generator<void, void> {
  const say: Say = (path, line, message) => {
    if (problems.length < 50) problems.push({ path, message, ...(line !== undefined && { line }) });
  };
  const files = new Map(texts.map((f) => [f.path, f.text]));
  const known = knownIn(files);
  yield* markupProblems(files, { known, reading }, say);
  const design = files.get('design.json') ?? '{}';
  const { move } = JSON.parse(design) as { move?: string };
  if (move !== undefined && !known.motions.has(move))
    say('design.json', lineOf(design, move), `moves screens by "${move}", but ${MOTIONS_FILE} has no motion "${move}"`);
  flowProblems(files, known, say);
}
