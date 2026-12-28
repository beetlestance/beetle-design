/* What a version's files must hold for components: a component's own `<style>`, its slots and what
   fills them, `data` on a `<bd-use>` and the motions used by name (motions.ts). Only markup that uses these is judged, so a design without
   them is as it was. The files have passed the other checks. Pure. */
import { isDataPath, type DesignStates } from '@beetle-design/contracts';
import { statesNamed } from '@beetle-design/contracts/address';
import {
  ATTR_PREFIX,
  isFedProperty,
  isFillable,
  isMarkName,
  MARK_PREFIX,
  PROP_PREFIX,
  varsOf,
} from '@beetle-design/contracts/attributes';
import { rulesOf, styleLineRules } from './css-rules.js';
import type { Element } from './design-html.js';
import type { Reading } from './design-reading.js';
import type { DesignProblem, DesignText } from './design.js';
import type { Files, Parts } from './handoff-parts.js';
import { motionProblems, MOTIONS_FILE } from './motions.js';
import { member, schemaOf, schemaPath, valuesOf } from './row-values.js';

interface Source {
  path: string;
  text: string;
  elements: Element[];
}

type Say = (path: string, line: number, message: string) => void;

const slotName = /^[a-z0-9][a-z0-9-]{0,39}$/;

const inTemplate = (el: Element): boolean =>
  el.parent !== undefined && (el.parent.tag === 'template' || inTemplate(el.parent));

/** A `<bd-slot>` that is a component's place for content, not what a use puts into one. */
const isPlace = (el: Element) => el.tag === 'bd-slot' && el.parent?.tag !== 'bd-use';

/** Rules that only say when their rules apply. */
const otherGroup = /@(layer|scope|document)\b/i;

const keyframes = /^@(-\w+-)?keyframes\b/i;
const keyframesText = /@(-\w+-)?keyframes\b/i;

function cssProblems({ path, text }: Source, style: Element, say: Say) {
  if ([...style.attrs.keys()].some((name) => name !== 'data-id'))
    say(path, style.line, 'has attributes on <style>; write @media inside it');
  const css = text.slice(style.openEnd, style.closeStart);
  css.split('\n').forEach((line, i) => {
    for (const [rule, message] of styleLineRules) if (rule.test(line)) say(path, style.line + i, message);
  });
  const rules = rulesOf(css);
  const motions = rules.filter((rule) => keyframes.test(rule.selector));
  if (motions.length > 0)
    say(
      path,
      style.line + css.slice(0, css.search(keyframesText)).split('\n').length - 1,
      `has @keyframes in <style>; put them in ${MOTIONS_FILE} and use them here by name`,
    );
  if (rules.some((r) => !motions.includes(r) && (r.selector.startsWith('@') || otherGroup.test(r.context))))
    say(
      path,
      style.line,
      'has a rule in <style> that would reach the whole page (@font-face, @import, @layer and the like); put it in styles/',
    );
}

/** The label of the sheet a component is shown on with others. */
function sheetProblems({ path, elements }: Source, say: Say) {
  for (const template of elements.filter((e) => e.tag === 'template')) {
    const label = template.attrs.get('data-sheet');
    if (label !== undefined && (!label.trim() || label.length > 40))
      say(path, template.line, 'has a data-sheet label that is empty or longer than 40 characters');
  }
}

/** A use draws the first element of the template: whatever else it held would be lost unsaid. */
function rootProblem({ path, elements }: Source, say: Say) {
  const template = elements.find((el) => !el.parent && el.tag === 'template');
  if (template && (template.children.length > 1 || template.text))
    say(
      path,
      template.line,
      'has more than one element, or text of its own, directly in its <template>, and only the first element would be drawn; put them all inside one element',
    );
}

/** The component's own style and the slots it offers, by name. */
function componentProblems(source: Source, say: Say): Set<string> {
  const { path, elements } = source;
  for (const el of elements) if (!el.parent && el.tag === 'style') cssProblems(source, el, say);
  sheetProblems(source, say);
  rootProblem(source, say);
  const slots = new Set<string>();
  for (const el of elements.filter((e) => isPlace(e) && inTemplate(e))) {
    const name = el.attrs.get('name') ?? '';
    if (el.parent?.tag === 'template') say(path, el.line, 'has <bd-slot> as its own element; put it inside one');
    else if (!slotName.test(name)) say(path, el.line, 'has <bd-slot> without a name such as body');
    else if (slots.has(name)) say(path, el.line, `has slot "${name}" twice`);
    slots.add(name);
  }
  return slots;
}

/** What one `<bd-use>` puts inside, against the slots its component offers. */
function fillProblems({ path }: Source, use: Element, offered: ReadonlySet<string>, say: Say) {
  const given = use.children.filter((c) => c.tag === 'bd-slot');
  if (offered.size === 0 && given.length === 0) return;
  const component = `components/${use.attrs.get('name') ?? ''}.html`;
  if (given.length < use.children.length || use.text)
    say(path, use.line, `has content outside <bd-slot name> in a use of ${component}, which would not be drawn`);
  const filled = new Set<string>();
  for (const slot of given) {
    const name = slot.attrs.get('name') ?? '';
    if (!offered.has(name)) say(path, slot.line, `fills slot "${name}", which ${component} does not have`);
    else if (filled.has(name)) say(path, slot.line, `fills slot "${name}" twice`);
    filled.add(name);
  }
}

function useProblems(source: Source, use: Element, slots: ReadonlyMap<string, Set<string>>, say: Say) {
  const data = use.attrs.get('data');
  if (data !== undefined && !isDataPath(data))
    say(source.path, use.line, `has data="${data}", which is not a content key such as menus.screens`);
  // A missing component is the screen's to say when it is drawn, as before.
  const offered = slots.get(`components/${use.attrs.get('name') ?? ''}.html`);
  if (offered) fillProblems(source, use, offered, say);
}

const isObject = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether the content schema or a fixture has an object there, in a list's rows too. */
function contentOf(files: Files) {
  const json = (name: string) => JSON.parse(files.get(name) ?? 'null') as unknown;
  const schema = json('content.schema.json');
  const fixtures = [...files.keys()].filter((p) => p.startsWith('fixtures/')).map(json);
  const declared = (at: unknown) => isObject(member(at, 'properties'));
  return ({ path, read }: Parts['data'][number]): boolean =>
    declared(member(schema, schemaPath(path))) ||
    declared(schemaOf(schema, read)) ||
    fixtures.some((f) => isObject(member(f, path)) || valuesOf({ fixture: f, schema }, read).some(isObject));
}

/** Whether every fixture that says something there says names and numbers, and one of them does. */
function measured(files: Files) {
  const json = (name: string) => JSON.parse(files.get(name) ?? 'null') as unknown;
  const schema = json('content.schema.json');
  const fixtures = [...files.keys()].filter((p) => p.startsWith('fixtures/')).map(json);
  return ({ read }: Parts['data'][number]): boolean => {
    const said = fixtures.flatMap((fixture) => valuesOf({ fixture, schema }, read)).filter((v) => v !== undefined);
    return said.length > 0 && said.every((value) => varsOf(value) !== undefined);
  };
}

const noObject = ({ path, vars }: Parts['data'][number]) =>
  vars
    ? `has data-vars="…" reading "${path}", which is not an object of names to numbers in the content`
    : `has data="…" reading "${path}": neither content.schema.json nor a fixture has an object there`;

/** `data` that no screen's content has, followed through the components as the frame follows it. */
function* dataProblems(files: Files, reading: Reading, say: Say): Generator<void, void> {
  const screens = [...files.keys()].flatMap((path) => /^screens\/(.+)\.html$/.exec(path)?.[1] ?? []);
  const seen = new Set<string>();
  // Read once, and only when some screen uses `data`.
  let namesObject: ReturnType<typeof contentOf> | undefined;
  let namesNumbers: ReturnType<typeof measured> | undefined;
  for (const screen of screens) {
    const { data, deep } = reading.parts(screen);
    if (deep && !seen.has(`${deep.file} ${deep.line}`)) {
      seen.add(`${deep.file} ${deep.line}`);
      say(deep.file, deep.line, 'has data-each inside a list that is inside a list; lists go one deep');
    }
    for (const use of data) {
      const key = `${use.file} ${use.line} ${use.path}`;
      const holds = use.vars ? (namesNumbers ??= measured(files)) : (namesObject ??= contentOf(files));
      if (seen.has(key) || holds(use)) continue;
      seen.add(key);
      say(use.file, use.line, noObject(use));
    }
    yield;
  }
}

/** `data-when` on what is not drawn as an element of its own would be silently dropped. */
const undrawn = new Set(['bd-use', 'bd-slot', 'template']);

/** A state condition names states of its screen; in a component, of a screen that places it (of any
    screen when none does). */
function* stateProblems(
  { files, reading }: { files: Files; reading: Reading },
  sources: readonly Source[],
  say: Say,
): Generator<void, void> {
  const { screens } = JSON.parse(files.get('states.json') ?? '{}') as DesignStates;
  const placed = Object.keys(screens).map((id) => ({
    path: `screens/${id}.html`,
    components: reading.parts(id).components,
    states: (screens[id]?.states ?? []).map((s) => s.id),
  }));
  const statesFor = (path: string) => {
    const own = placed.filter((s) => s.path === path || s.components.has(path));
    return new Set((own.length || !path.startsWith('components/') ? own : placed).flatMap((s) => s.states));
  };
  for (const { path, elements } of sources) {
    for (const el of elements) conditionProblems(path, el, statesFor, say);
    yield;
  }
}

/** The states a `data-when` or a mark names; says what is wrong with the mark itself. */
function namedBy(path: string, el: Element, [attribute, value]: [string, string], say: Say): string[] | undefined {
  if (attribute === 'data-when') return statesNamed(value);
  if (!attribute.startsWith(MARK_PREFIX)) return undefined;
  const named = statesNamed(value);
  if (!isMarkName(attribute.slice(MARK_PREFIX.length)))
    say(path, el.line, `has ${attribute}, whose name is taken or not lower case; use one such as data-mark-busy`);
  else if (!named) say(path, el.line, `has ${attribute}="${value}"; write state: and the states`);
  return named;
}

function conditionProblems(path: string, el: Element, statesFor: (path: string) => Set<string>, say: Say) {
  const whose = path.startsWith('components/') ? 'no screen that uses it has' : 'this screen does not have';
  for (const entry of el.attrs) {
    const named = namedBy(path, el, entry, say);
    if (!named) continue;
    const [attribute] = entry;
    if (undrawn.has(el.tag))
      say(path, el.line, `has ${attribute}="state:…" on <${el.tag}>, which does not read it; put it on an element`);
    if (named.length === 0) say(path, el.line, `has ${attribute}="state:" without a state`);
    const states = statesFor(path);
    for (const name of named)
      if (!states.has(name)) say(path, el.line, `names state "${name}" in ${attribute}, which ${whose}`);
  }
}

const FILLED =
  'aria-*, data-*, role, title, alt, placeholder, value, type, name, maxlength, readonly, disabled, checked, selected, open, tabindex, for, href, data-go, data-move and data-opens';

/** Why this attribute may not be filled on this element; undefined when it may. */
function nameProblem(el: Element, attribute: string): string | undefined {
  const name = attribute.slice(ATTR_PREFIX.length);
  // On a `bd-use` it is one of the use's properties, which the component reads as `prop:`.
  if (el.tag === 'bd-use')
    return isFedProperty(name)
      ? undefined
      : `has ${attribute} on <bd-use>; name, data, kind and data-bd-*, data-prop-* and data-attr-* cannot be filled, and for where a press goes give a property, such as data-attr-to, and write data-go="prop:to" in the component`;
  return isFillable(name) ? undefined : `has ${attribute}; only ${FILLED} can be filled`;
}

/** What is wrong with one `data-attr-*`; undefined when nothing is. */
function fillProblem(path: string, el: Element, attribute: string, value: string): string | undefined {
  const named = nameProblem(el, attribute);
  if (named) return named;
  const fromUse = value.startsWith(PROP_PREFIX);
  if (fromUse && path.startsWith('screens/')) return `has ${attribute}="${value}"; only a component has a use to read`;
  if (!fromUse && undrawn.has(el.tag) && el.tag !== 'bd-use')
    return `has ${attribute} on <${el.tag}>, which reads no content; write prop:…`;
  if (!isDataPath(fromUse ? value.slice(PROP_PREFIX.length) : value))
    return `has ${attribute}="${value}"; write a content key, or prop: and a property of the use`;
  return undefined;
}

function attributeProblems(path: string, el: Element, say: Say) {
  if (el.attrs.has('data-each') && el.attrs.has('data-k'))
    say(path, el.line, 'has data-k on a data-each element, which would replace its rows; put it on an element inside');
  for (const [attribute, value] of el.attrs) {
    if (!attribute.startsWith(ATTR_PREFIX)) continue;
    const problem = fillProblem(path, el, attribute, value);
    if (problem) say(path, el.line, problem);
  }
}

export function* partProblems(
  texts: readonly DesignText[],
  problems: DesignProblem[],
  reading: Reading,
): Generator<void, void> {
  const say: Say = (path, line, message) => {
    if (problems.length < 50) problems.push({ path, line, message });
  };
  const sources: Source[] = [];
  for (const file of texts.filter((f) => f.path.endsWith('.html'))) {
    sources.push({ ...file, elements: reading.parse(file.text) });
    yield;
  }
  const slots = new Map<string, Set<string>>();
  for (const source of sources)
    if (source.path.startsWith('components/')) {
      slots.set(source.path, componentProblems(source, say));
      yield;
    }
  for (const source of sources) {
    for (const el of source.elements) {
      if (el.tag === 'bd-use') useProblems(source, el, slots, say);
      attributeProblems(source.path, el, say);
      if (isPlace(el) && source.path.startsWith('screens/'))
        say(source.path, el.line, 'has <bd-slot> outside a <bd-use>; a screen has no slot to offer');
    }
    yield;
  }
  const files = new Map(texts.map((f) => [f.path, f.text]));
  yield* dataProblems(files, reading, say);
  yield* stateProblems({ files, reading }, sources, say);
  yield* motionProblems(files, say, reading.parse);
}
