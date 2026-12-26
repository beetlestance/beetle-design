/* Break UI's run of one screen. The page as designed is looked at first; then whole sets of content,
   every field at once, in each state and place. What the sets break that the designed page does not
   is traced to a field, and explained once. Findings are told as they are known. */
import { lookKey, WANTED_MAX, type Condition, type LookFinding } from '../../../../frame/protocol.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from '../model.js';
import { blame, longestFit, type Shows } from './attribute.js';
import { worstFirst } from './findings.js';
import { batches } from '../checkBatches.js';
import { baselineLook } from '../sharedChecks.js';
import { borrow } from '../background.js';
import { Bench } from './bench.js';
import type { Fixture } from './fixture.js';
import { findingsOf, membersOf, representatives } from './group.js';
import { heldOf } from './held.js';
import { unknownIn } from './limits.js';
import { fieldOn } from './near.js';
import type { Observed, Page } from './observed.js';
import { placesOf, type Place } from './places.js';
import type { Run } from './results.js';
import { roundsOf, withUses, type Round, type Use } from './rounds.js';
import { profileOf, type ScreenContent } from './screen.js';
import { settle } from './settle.js';
import { valuesOf } from './values.js';
import { worstUses, worstWith } from './worst.js';

export interface Control {
  stopped: () => boolean;
  update: (change: Partial<Run>) => void;
  /** `close` is called if the run is stopped, so a page that is not answering is not waited for. */
  onStop: (close: () => void) => void;
}

/** A state with fields of its own, and the sets that fill them. */
interface Looked {
  state: StateDef;
  rounds: Round[];
  /** The same without the interface's own words, for the conditions: a translation is one "if" and
      a condition another. */
  data: Round[];
}

interface Going {
  design: Design;
  screen: ScreenDef;
  content: ScreenContent;
  current?: { page: Bench; release: (broken?: boolean) => void };
  signal: AbortSignal;
  readonly bench: Bench;
  control: Control;
  places: Place[];
  /** By state and place: what the page as designed has, so what is not news. */
  before: Map<string, Set<string>>;
  seen: Map<string, Observed>;
  /** Looks already made, by state, place and the values on the page. */
  looks: Map<string, Set<string>>;
  /** Fields the page showed at some size. */
  shown: Set<string>;
}

class Stopped extends Error {}

/** Draws a state at a place; the reason it does not load, or null. */
async function draw(going: Going, state: StateDef, place: Place, fixture?: Fixture): Promise<string | null> {
  if (going.control.stopped()) throw new Stopped();
  const { design, screen } = going;
  const skin = design.file.skins[0]?.id ?? '';
  const drawing = drawingOf(design, { screen, state, profile: profileOf(screen), skin, fixture });
  if (!drawing.ok) return drawing.reason;
  const conditions: Condition[] = place.conditions;
  // Keep look, explanation and rectangles on the same page. Yield it before
  // the next fixture so even a one-slot browser can run the selected check.
  going.current?.release();
  going.current = await borrow('break', Bench, going.signal);
  going.signal.throwIfAborted();
  return going.bench.load({ ...drawing.payload, conditions }, place);
}

async function lookAt(going: Going, state: StateDef, place: Place, fixture?: Fixture): Promise<LookFinding[]> {
  return (await draw(going, state, place, fixture)) === null ? going.bench.look() : [];
}

const atPlace = (state: StateDef, place: Place | string) =>
  `${state.id}|${typeof place === 'string' ? place : place.id}`;

/** The problems of a page with only these values on it, looked at once. */
function showing(going: Going, state: StateDef, place: Place, wanted: string): Shows {
  return async (uses) => {
    const key = `${atPlace(state, place)}|${JSON.stringify(uses)}`;
    let found = going.looks.get(key);
    if (!found) {
      const findings = await lookAt(going, state, place, withUses(going.content, uses));
      found = new Set(findings.map(lookKey));
      going.looks.set(key, found);
    }
    return found.has(wanted);
  };
}

const observedOf = (found: LookFinding, state: StateDef, place: Place) => ({
  ...{ id: lookKey(found), rule: found.rule, level: found.level, anchors: found.anchors, row: found.row },
  part: found.part,
  ...{ state: state.id, places: [place.id], worst: [] },
  ...{ seenIn: new Map<string, readonly Use[]>(), pages: new Map<string, Page | null>() },
  ...{ cause: undefined, fix: undefined, explained: false },
});

/** A problem the designed content has itself under a condition is put on the field it breaks. */
function ownBreak(going: Going, found: LookFinding, state: StateDef, place: Place) {
  const id = lookKey(found);
  const known = going.seen.get(id);
  if (known) return void (known.places.includes(place.id) || known.places.push(place.id));
  const field = fieldOn(going.content, found.anchors[0]) ?? fieldOn(going.content, found.anchors[1]);
  if (field === undefined) return;
  going.seen.set(id, {
    ...observedOf(found, state, place),
    ...{ field, value: 'demo', uses: [], from: undefined, fits: undefined },
    ...{ together: false, translated: false },
  });
}

/** Notes which of these fields, of this state and not shown yet, have elements on the page drawn. */
async function noteShown(going: Going, state: StateDef, names: Iterable<string>) {
  const { content, shown } = going;
  const wanted = [...new Set(names)].filter((name) => !shown.has(name) && content.states.get(name)?.id === state.id);
  const chains = wanted.map((name) => ({ name, at: content.at.get(name) ?? [] }));
  const anchors = chains.flatMap((c) => c.at.flatMap((chain) => chain.slice(0, 1)));
  if (anchors.length === 0) return;
  const rects = await going.bench.rects(anchors);
  for (const { name, at } of chains) {
    const visible = at.some(([a]) => !a || (rects[`${a.file}#${a.id}`] ?? []).some((r) => r.w > 0 && r.h > 0));
    if (visible) shown.add(name);
  }
}

interface Baseline {
  looked: Looked;
  failed: string | null;
  plain: Map<string, Set<string>>;
  breaks: { found: LookFinding; place: Place }[];
}

/** Measure each original page once. A condition compares only with the
    unmodified content at the same dimensions in this state. */
async function baselineAt(going: Going, row: Baseline, place: Place) {
  const { state } = row.looked;
  row.failed = await draw(going, state, place);
  if (row.failed !== null) return;
  const found = await baselineLook(going, state, place);
  const keys = new Set(found.map(lookKey));
  const size = place.width + 'x' + place.height;
  if (!place.conditions.length) {
    row.plain.set(size, keys);
    going.before.set(atPlace(state, place), keys);
    await noteShown(
      going,
      state,
      going.content.fields.map((f) => f.name),
    );
    return;
  }
  const plain = row.plain.get(size) ?? new Set<string>();
  for (const f of found) if (!plain.has(lookKey(f))) row.breaks.push({ found: f, place });
  going.before.set(atPlace(state, place), new Set([...plain, ...keys]));
}

/** Each place visits a batch of states before the frame changes size.
    Replay findings in state order so the same field gets the first break. */
async function baseline(going: Going, states: Looked[]): Promise<Looked[]> {
  const loads: Looked[] = [];
  let failed: string | null = null;
  for (const batch of batches(states, (s) => s.state.id)) {
    const rows: Baseline[] = batch.map((looked) => ({ looked, failed: null, plain: new Map(), breaks: [] }));
    for (const place of going.places) {
      for (const row of rows) if (row.failed === null) await baselineAt(going, row, place);
    }
    for (const row of rows) {
      for (const { found, place } of row.breaks) ownBreak(going, found, row.looked.state, place);
      if (row.failed === null) loads.push(row.looked);
      else failed = row.failed;
    }
  }
  if (loads.length === 0 && failed !== null) throw new Error(`The screen does not load as it is: ${failed}`);
  return loads;
}

/** A break already traced, seen at another size. */
function alsoAt(known: Observed, place: Place, uses: readonly Use[]): void {
  if (!known.places.includes(place.id)) known.places.push(place.id);
  if (!known.seenIn.has(place.id)) known.seenIn.set(place.id, uses);
}

/** The size one value does it from; several together keep theirs. */
const fitOf = (content: ScreenContent, { use, together }: { use: Use; together: boolean }, shows: Shows) =>
  together ? { from: use.size || undefined, fits: undefined } : longestFit(content, use, shows);

/** A problem a set shows that the designed page does not. */
async function trace(going: Going, found: LookFinding, state: StateDef, place: Place, round: Round) {
  const id = lookKey(found);
  const known = going.seen.get(id);
  // What a condition breaks by itself, and a value breaks without it, is the value's.
  if (known && !(known.value === 'demo' && place.conditions.length === 0)) return alsoAt(known, place, round.uses);
  const shows = showing(going, state, place, id);
  const blamed = await blame(going.content, found, round.uses, shows);
  if (!blamed) return;
  const { use, uses, together, translated } = blamed;
  const fit = await fitOf(going.content, blamed, shows);
  going.seen.set(id, {
    ...observedOf(found, state, place),
    ...{ field: use.field, value: use.value, uses, together, translated, ...fit },
    places: [...new Set([place.id, ...(known?.places ?? [])])],
    seenIn: new Map([...(known?.seenIn ?? []), [place.id, round.uses]]),
  });
}

/** One set in one state at one place: each new problem is traced to a field and its size. */
async function trySet(going: Going, state: StateDef, place: Place, round: Round) {
  const before = going.before.get(atPlace(state, place)) ?? new Set();
  if ((await draw(going, state, place, round.fixture)) !== null) return;
  const findings = await going.bench.look();
  // A field the designed content leaves empty is on the page only once a set fills it.
  await noteShown(
    going,
    state,
    round.uses.map((u) => u.field),
  );
  for (const found of findings) if (!before.has(lookKey(found))) await trace(going, found, state, place, round);
}

/** What one answer had no time for is asked again, as long as each asking gets further. */
async function ask(going: Going, group: Observed[]) {
  let wanted = group.slice(0, WANTED_MAX);
  while (wanted.length > 0) {
    const answers = new Map((await going.bench.explain(wanted)).map((a) => [lookKey(a), a]));
    for (const one of wanted) {
      const answer = answers.get(one.id);
      if (!answer) continue;
      // What the finding's own page shows, not the page of many values it was first seen on.
      one.part = answer.part;
      one.cause = answer.cause ?? undefined;
      one.fix = answer.fix ?? undefined;
    }
    const left = wanted.filter((one) => !answers.has(one.id));
    wanted = left.length < wanted.length ? left : [];
  }
}

/** The cause and fix of each finding's own problem that has not been asked for yet, a page at a time. */
async function explain(going: Going, states: Looked[]) {
  const pages = new Map<string, Observed[]>();
  for (const one of representatives(going.content, [...going.seen.values()])) {
    if (one.explained) continue;
    const key = JSON.stringify([one.state, one.places[0], one.uses]);
    pages.set(key, [...(pages.get(key) ?? []), one]);
  }
  for (const group of pages.values()) {
    const [first] = group as [Observed, ...Observed[]];
    const state = states.find((s) => s.state.id === first.state)?.state;
    const place = going.places.find((p) => p.id === first.places[0]);
    for (const one of group) one.explained = true;
    if (!state || !place) continue;
    if ((await draw(going, state, place, withUses(going.content, first.uses))) === null) await ask(going, group);
  }
}

/** A page for each place of each finding so far, looked at where not yet known. */
async function confirm(going: Going, states: Looked[]) {
  const findings = membersOf(going.content, [...going.seen.values()]);
  await settle(going.content, findings, going.places, (one, id, place) => {
    const state = states.find((s) => s.state.id === id)?.state;
    return state && showing(going, state, place, one.id);
  });
}

/** Worst case at each place with what broke there put in, and which problems it shows, for its
    marks on the board. */
async function worstCase(going: Going, states: Looked[]) {
  const findings = worstFirst(findingsOf(going.design, going.content, [...going.seen.values()], going.places));
  const pages: Run['worst'] = {};
  for (const place of going.places) {
    const uses = worstUses(going.content, findings, place.id);
    pages[place.id] = uses;
    // Still keep the board's fixture, but no marks can be added without a finding.
    if (going.seen.size === 0) continue;
    const fixture = worstWith(going.content, uses);
    for (const { state } of states) {
      const keys = new Set((await lookAt(going, state, place, fixture)).map(lookKey));
      for (const one of going.seen.values())
        if (keys.has(one.id) && !one.worst.includes(place.id)) one.worst.push(place.id);
    }
  }
  going.control.update({ worst: pages });
}

/** The plain state first, then each other one that shows a field, with sets of its own fields. */
function statesOf(screen: ScreenDef, content: ScreenContent): Looked[] {
  const used = new Set(content.states.values());
  return screen.states
    .filter((state) => used.has(state))
    .sort((a, b) => Number(a.open !== null) - Number(b.open !== null))
    .map((state) => {
      const own = content.fields.filter((f) => content.states.get(f.name) === state);
      const lists = new Set(own.map((f) => f.list));
      const fields = content.fields.filter((f) => own.includes(f) || lists.has(f.name));
      const rounds = (of: typeof fields) => roundsOf({ fixture: content.fixture, fields: of });
      return { state, rounds: rounds(fields), data: rounds(fields.filter((f) => !f.copy)) };
    });
}

/** A field is done once every one of its values was on a page. */
function fieldsDone(going: Going, states: Looked[], r: number): number {
  return going.content.fields.filter((field) => {
    const rounds = states.find((s) => s.state === going.content.states.get(field.name))?.rounds.length ?? 0;
    return r + 1 >= (field.list === null ? Math.min(rounds, valuesOf(field).length) : rounds);
  }).length;
}

function tell(going: Going, change: Partial<Run>) {
  const findings = findingsOf(going.design, going.content, [...going.seen.values()], going.places);
  going.control.update({ ...change, findings });
}

async function sets(going: Going, states: Looked[]) {
  const most = Math.max(0, ...states.map((s) => s.rounds.length));
  for (let r = 0; r < most; r += 1) {
    for (const place of going.places)
      for (const { state, rounds, data } of states) {
        const round = (place.conditions.length > 0 ? data : rounds)[r];
        if (round) await trySet(going, state, place, round);
      }
    await explain(going, states);
    await confirm(going, states);
    tell(going, { done: fieldsDone(going, states, r) });
  }
}

export async function runScreen(
  design: Design,
  screen: ScreenDef,
  content: ScreenContent,
  control: Control,
): Promise<void> {
  const abort = new AbortController();
  control.onStop(() => abort.abort());
  const places = placesOf(design);
  const going: Going = {
    ...{ design, screen, content, control, places, signal: abort.signal },
    get bench(): Bench {
      if (!this.current) throw new Stopped();
      return this.current.page;
    },
    ...{ before: new Map(), seen: new Map(), looks: new Map(), shown: new Set() },
  };
  control.update({ state: 'running', fields: content.fields.length, unknown: unknownIn(content.fields) });
  try {
    const states = await baseline(going, statesOf(screen, content));
    tell(going, {});
    await sets(going, states);
    await worstCase(going, states);
    const findings = findingsOf(design, content, [...going.seen.values()], places);
    // One finding may speak for several fields that break alike.
    const broken = new Set([...findings, ...going.seen.values()].map((f) => f.field));
    const unseen = content.fields.filter((f) => !going.shown.has(f.name) && !broken.has(f.name)).map((f) => f.name);
    control.update({ done: content.fields.length, findings, unseen, held: heldOf(content, broken, unseen) });
  } catch (error) {
    going.current?.release(true);
    if (!(error instanceof Stopped)) throw error;
  } finally {
    going.current?.release();
  }
}
