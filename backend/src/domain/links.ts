/* Where a press goes (`data-go`, `data-move`), design.json's `move` and flows.json: every screen,
   state and motion named must be there. The files have passed the other checks. Pure. */
import { checkDesignFlows, type DesignFlows, type DesignStates } from '@beetle-design/contracts';
import { PROP_PREFIX } from '@beetle-design/contracts/attributes';
import { BACK, targetOf } from '@beetle-design/contracts/links';
import type { Element } from './design-html.js';
import type { Reading } from './design-reading.js';
import type { DesignProblem, DesignText } from './design.js';
import type { Files } from './handoff-parts.js';
import { motionNames, MOTIONS_FILE } from './motions.js';

export const FLOWS_FILE = 'flows.json';

type Say = (path: string, line: number | undefined, message: string) => void;

/** What a link may name. */
interface Known {
  states: Map<string, string[]>;
  motions: Set<string>;
}

function knownIn(files: Files): Known {
  const { screens } = JSON.parse(files.get('states.json') ?? '{}') as DesignStates;
  return {
    states: new Map(Object.entries(screens).map(([id, screen]) => [id, screen.states.map((s) => s.id)])),
    motions: new Set(motionNames(files)),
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
  return value === BACK ? undefined : targetProblem(value, known);
}

const undrawn = new Set(['bd-use', 'bd-slot', 'template']);

/** What is written on one element, but for what its use says (`prop:`). */
function elementProblems(path: string, el: Element, known: Known, say: Say) {
  if (el.attrs.has('data-move') && !el.attrs.has('data-go'))
    say(path, el.line, 'has data-move without data-go, so nothing would move');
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
  for (const screen of known.states.keys()) {
    for (const { file, line, name, value } of reading.parts(screen).links) {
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
