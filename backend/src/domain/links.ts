/* The interactions (interactions.json), design.json's `move` and flows.json (flows and actors): every
   screen, state and motion named must be there, and every press a control says must be a press's
   name, also those the content gives (`data-attr-data-press`), in every fixture a screen is designed
   for. The files have passed the other checks. Pure. */
import {
  checkDesignFlows,
  checkDesignInteractions,
  checkDesignScreenInteractions,
  type DesignFlows,
  type DesignStates,
} from '@beetle-design/contracts';
import { fillValueProblem, PRESS_ATTR, PROP_PREFIX, usedBy } from '@beetle-design/contracts/attributes';
import { contentFiles, contentOf, dataLists } from '@beetle-design/contracts/folders';
import { ALL_FILE, type Rule, type Rules, screenFile } from '@beetle-design/contracts/interactions';
import { BACK, targetOf } from '@beetle-design/contracts/links';
import type { Element } from './design-html.js';
import type { Reading } from './design-reading.js';
import type { DesignProblem, DesignText } from './design.js';
import type { Files, Parts } from './handoff-parts.js';
import { motionNames, MOTIONS_FILE } from './motions.js';
import { valuesOf, type Content } from './row-values.js';

export const FLOWS_FILE = 'flows.json';

type Say = (path: string, line: number | undefined, message: string) => void;

/** What may be named. */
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

/** What the content gives a press or `maxlength`: none for no value or empty text. */
function contentProblem(name: string, value: unknown): string | undefined {
  // A key that is not there is the drawing's to say, as for any other.
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' && typeof value !== 'number') return `which is not text`;
  const problem = fillValueProblem(name, String(value));
  return problem && `which ${problem}`;
}

/** Elements that are not drawn as ones of their own. */
export const isUndrawn = (tag: string) => usedBy(tag) !== undefined || tag === 'slot' || tag === 'template';

/** What one screen takes from content, in each of its content sets. */
function fedProblems(
  { fed }: Pick<Parts, 'fed'>,
  contents: readonly [string, Content][],
  { say, seen }: { say: Say; seen: Set<string> },
) {
  for (const { file, line, name, read } of fed)
    for (const [profile, content] of contents) {
      const key = `${file} ${line} ${name} ${profile} ${JSON.stringify(read)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const value of valuesOf(content, read)) {
        const problem = contentProblem(name, value);
        if (!problem) continue;
        const given = String(JSON.stringify(value)).slice(0, 80);
        say(file, line, `takes ${name} from "${read.key}", and ${profile} has ${given} there, ${problem}`);
        break;
      }
    }
}

/** What is written on one element, but for what its use says (`prop:`). */
function elementProblems(path: string, el: Element, say: Say) {
  const press = el.attrs.get(PRESS_ATTR);
  if (press !== undefined) {
    const fromUse = press.startsWith(PROP_PREFIX);
    if (isUndrawn(el.tag)) say(path, el.line, `has ${PRESS_ATTR} on <${el.tag}>, which is not drawn; a use says press`);
    else if (fromUse && path.startsWith('screens/'))
      say(path, el.line, `has ${PRESS_ATTR}="${press}"; only a component has a use to read`);
    else if (!fromUse) {
      const problem = fillValueProblem(PRESS_ATTR, press);
      if (problem) say(path, el.line, `has ${PRESS_ATTR}="${press}", which ${problem}`);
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
    for (const el of reading.parse(text)) elementProblems(path, el, say);
    yield;
  }
  const seen = new Set<string>();
  // Read once, and only when some screen takes a press from content: each file is a layer of many
  // contents, and the schema is part of them all.
  const parsed = new Map<string, unknown>();
  const json = (path: string) => {
    if (!parsed.has(path)) parsed.set(path, JSON.parse(files.get(path) ?? 'null'));
    return parsed.get(path);
  };
  const read = new Map<string, Content>();
  const contents = (screen: string) =>
    (known.profiles.get(screen) ?? []).flatMap((profile) =>
      dataLists(files, screen).map((data): [string, Content] => {
        const layers = contentFiles(files, screen, profile, data);
        const name = layers.at(-1) ?? `fixtures/${profile}.json`;
        const key = layers.join();
        const made = read.get(key) ?? {
          fixture: contentOf(files, { screen, profile, data }, json),
          schema: json('content.schema.json'),
        };
        read.set(key, made);
        return [name, made];
      }),
    );
  for (const screen of known.states.keys()) {
    const parts = reading.parts(screen);
    if (parts.fed.length) fedProblems(parts, contents(screen), { say, seen });
    for (const { file, line, value } of parts.presses) {
      const key = `${file} ${line} ${value}`;
      const problem = seen.has(key) ? undefined : fillValueProblem(PRESS_ATTR, value);
      seen.add(key);
      if (problem) say(file, line, `gives a component a press "${value}", which ${problem}`);
    }
    yield;
  }
}

/** The line a JSON file first says a text on, from `from` on. */
const lineOf = (text: string, said: string, from = 0) => {
  const at = text.indexOf(JSON.stringify(said), from);
  return at < 0 ? undefined : text.slice(0, at).split('\n').length;
};

/** A JSON file held against its schema; problems are said of it. */
function readAs<T>(
  files: Files,
  path: string,
  check: (value: unknown) => { ok: true; value: T } | { ok: false; errors: string[] },
  say: Say,
): T | undefined {
  const text = files.get(path);
  if (text === undefined) return undefined;
  let checked;
  try {
    checked = check(JSON.parse(text));
  } catch {
    say(path, undefined, 'is not valid JSON');
    return undefined;
  }
  if (checked.ok) return checked.value;
  checked.errors.slice(0, 5).forEach((error) => say(path, undefined, error));
  return undefined;
}

interface Named {
  path: string;
  text: string;
  /** The screen a target without a dot is a state of; undefined at the top. */
  screen?: string | undefined;
}

/** Why a rule's target, written on a screen or at the top, is not there. */
function ruleTargetProblem(target: string, screen: string | undefined, known: Known): string | undefined {
  if (target === BACK) return undefined;
  if (target.includes('.')) return targetProblem(target, known);
  return screen === undefined ? 'and here a target is screen.state' : targetProblem(`${screen}.${target}`, known);
}

/** Why the states a rule adds or takes off are not there; none are written at the top. */
const changeProblems = ({ add = [], remove = [] }: Rule, screen: string, { states }: Known) =>
  [...add, ...remove]
    .filter((id) => !states.get(screen)?.includes(id))
    .map((id): [string, string] => [
      id,
      `changes what is on view by "${id}", but screen "${screen}" has no such state`,
    ]);

/** What a rule names that is not there: each name, and what to say of it. */
function whereProblems(press: string, rule: Rule, screen: string | undefined, known: Known): [string, string][] {
  // At the top the schema takes no change: a state is one screen's.
  const changes = screen === undefined ? [] : changeProblems(rule, screen, known);
  const targets = [rule.target ?? [], Object.values(rule.or ?? {})].flat().flatMap((target): [string, string][] => {
    const problem = ruleTargetProblem(target, screen, known);
    return problem ? [[target, `takes "${press}" to "${target}", ${problem}`]] : [];
  });
  return [...changes, ...targets];
}

/** Why a rule's target or motion is not there. */
function ruleProblems({ path, text, screen }: Named, rules: Rules, known: Known, say: Say) {
  for (const [press, rule] of Object.entries(rules)) {
    if (!rule) continue;
    const line = (said: string) => lineOf(text, said, Math.max(0, text.indexOf(`"${press}"`)));
    for (const [said, problem] of whereProblems(press, rule, screen, known)) say(path, line(said), problem);
    if (rule.move !== undefined && !known.motions.has(rule.move))
      say(
        path,
        line(rule.move),
        `moves "${press}" by "${rule.move}", but ${MOTIONS_FILE} has no motion "${rule.move}"`,
      );
  }
}

function interactionProblems(files: Files, known: Known, say: Say) {
  const all = readAs(files, ALL_FILE, checkDesignInteractions, say);
  if (all) ruleProblems({ path: ALL_FILE, text: files.get(ALL_FILE) as string }, all.on as Rules, known, say);
  for (const [screen, states] of known.states) {
    const path = screenFile(screen);
    const said = readAs(files, path, checkDesignScreenInteractions, say);
    if (!said) continue;
    const at = { path, text: files.get(path) as string, screen };
    ruleProblems(at, (said.on ?? {}) as Rules, known, say);
    for (const [state, { on }] of Object.entries(said.states ?? {})) {
      if (!states.includes(state))
        say(path, lineOf(at.text, state), `has rules for state "${state}", which screen "${screen}" does not have`);
      ruleProblems(at, on as Rules, known, say);
    }
  }
}

function writtenIn(files: Files): DesignFlows {
  try {
    const checked = checkDesignFlows(JSON.parse(files.get(FLOWS_FILE) ?? '{"flows":[]}'));
    return checked.ok ? checked.value : { flows: [] };
  } catch {
    return { flows: [] };
  }
}

/** The flows of flows.json as written; nothing when there is none. */
export const flowsOf = (files: Files): DesignFlows['flows'] => [...writtenIn(files).flows];

/** The actors of flows.json as written. */
export const actorsOf = (files: Files): NonNullable<DesignFlows['actors']> => [...(writtenIn(files).actors ?? [])];

type Actor = NonNullable<DesignFlows['actors']>[number];

interface Saying {
  say: Say;
  line: (said: string) => number | undefined;
}

/** Names that `known` lacks, each said with its line. */
function placeProblems(places: readonly [written: string, what: string][], known: Known, { say, line }: Saying) {
  for (const [written, what] of places) {
    const problem = targetProblem(written, known);
    if (problem) say(FLOWS_FILE, line(written), `${what} "${written}", ${problem}`);
  }
}

/** One actor's start, what they see and where they are taken instead. */
function actorProblems({ id, start, sees = [], instead = {} }: Actor, known: Known, saying: Saying) {
  placeProblems(
    [
      [start, `starts actor "${id}" at`],
      ...sees.map((s): [string, string] => [s, `lets actor "${id}" see`]),
      ...Object.entries(instead).flatMap(([from, to]): [string, string][] => [
        [from, `gives actor "${id}" another for`],
        [to, `takes actor "${id}" to`],
      ]),
    ],
    known,
    saying,
  );
}

function actorsProblems(text: string, actors: readonly Actor[], { known, say }: { known: Known; say: Say }) {
  const from = Math.max(0, text.indexOf('"actors"'));
  const line = (said: string) => lineOf(text, said, from);
  const ids = new Set<string>();
  for (const actor of actors) {
    if (ids.has(actor.id)) {
      const first = text.indexOf(JSON.stringify(actor.id), from);
      say(FLOWS_FILE, lineOf(text, actor.id, first + 1), `repeats actor "${actor.id}"`);
    }
    ids.add(actor.id);
    actorProblems(actor, known, { say, line });
  }
}

function flowProblems(files: Files, known: Known, say: Say) {
  const written = readAs(files, FLOWS_FILE, checkDesignFlows, say);
  if (!written) return;
  const text = files.get(FLOWS_FILE) as string;
  const actors = new Set((written.actors ?? []).map((a) => a.id));
  const ids = new Set<string>();
  for (const { id, start, ends, actor } of written.flows) {
    if (ids.has(id)) say(FLOWS_FILE, lineOf(text, id), `repeats flow "${id}"`);
    ids.add(id);
    const line = (said: string) => lineOf(text, said, Math.max(0, text.indexOf(`"${id}"`)));
    placeProblems(
      [
        [start, `starts flow "${id}" at`],
        ...(ends === undefined ? [] : [[ends, `ends flow "${id}" at`] as [string, string]]),
      ],
      known,
      { say, line },
    );
    if (actor !== undefined && !actors.has(actor))
      say(FLOWS_FILE, line(actor), `has flow "${id}" gone through by "${actor}", who is not one of the actors`);
  }
  actorsProblems(text, written.actors ?? [], { known, say });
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
  interactionProblems(files, known, say);
  flowProblems(files, known, say);
}
