/* Break UI's run of one screen. The page as designed is looked at first; then whole sets of content,
   every field at once, in each state and place. What the sets break that the designed page does not
   is traced to a field, and explained once. Findings are told as they are known. */
import { WANTED_MAX, lookKey } from '../../../../frame/protocol.js';
import type { Design, ScreenDef } from '../model.js';
import { worstFirst } from './findings.js';
import { baseline } from './baseline.js';
import { findingsOf, membersOf, representatives } from './group.js';
import { lookAt, onPage, showing, Stopped, together } from './going.js';
import type { Control, Drawn, Going, Looked } from './going.js';
import { heldOf } from './held.js';
import { unknownIn } from './limits.js';
import type { Observed } from './observed.js';
import { placesOf, type Place } from './places.js';
import type { Run } from './results.js';
import { roundsOf, withUses, type Use } from './rounds.js';
import type { ScreenContent } from './screen.js';
import { settle } from './settle.js';
import { tryRound } from './trace.js';
import { valuesOf } from './values.js';
import { worstUses, worstWith } from './worst.js';
import type { Fixture } from './fixture.js';

export type { Bench, Control } from './going.js';

/** What one answer had no time for is asked again, as long as each asking gets further. */
async function ask(page: Drawn, group: Observed[]) {
  let wanted = group.slice(0, WANTED_MAX);
  while (wanted.length > 0) {
    const answers = new Map((await page.explain(wanted)).map((a) => [lookKey(a), a]));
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

async function explainPage(going: Going, states: Looked[], group: Observed[]) {
  const [first] = group as [Observed, ...Observed[]];
  const state = states.find((s) => s.state.id === first.state)?.state;
  const place = going.places.find((p) => p.id === first.places[0]);
  for (const one of group) one.explained = true;
  if (!state || !place) return;
  const fixture = withUses(going.content.in(state.id), first.uses);
  await onPage(going, { state, place, fixture }, (page) => ask(page, group));
}

/** The cause and fix of each finding's own problem that has not been asked for yet, a page for
    those that share one. */
async function explain(going: Going, states: Looked[]) {
  const pages = new Map<string, Observed[]>();
  for (const one of representatives(going.content, [...going.seen.values()])) {
    if (one.explained) continue;
    const key = JSON.stringify([one.state, one.places[0], one.uses]);
    pages.set(key, [...(pages.get(key) ?? []), one]);
  }
  await together([...pages.values()].map((group) => explainPage(going, states, group)));
}

/** A page for each place of each finding so far, looked at where not yet known. */
async function confirm(going: Going, states: Looked[]) {
  const findings = membersOf(going.content, [...going.seen.values()]);
  await settle(going.content, findings, going.places, (one, id, place) => {
    const state = states.find((s) => s.state.id === id)?.state;
    return state && showing(going, state, place, one.id);
  });
}

/** Which problems each state's page shows with these values in its Worst case content. */
function worstPages(going: Going, states: Looked[], place: Place, uses: readonly Use[]) {
  // States with the same content are given the same page.
  const made = new Map<Fixture, Fixture>();
  return states.map(({ state }) => {
    const own = going.content.in(state.id);
    const fixture = made.get(own.fixture) ?? worstWith(own, uses);
    made.set(own.fixture, fixture);
    return lookAt(going, state, place, fixture);
  });
}

/** Worst case at each place with what broke there put in, and which problems it shows, for its
    marks on the board. */
async function worstCase(going: Going, states: Looked[]) {
  const findings = worstFirst(findingsOf(going.design, going.content, [...going.seen.values()], going.places));
  const pages: Run['worst'] = {};
  const drawn = going.places.map((place) => {
    const uses = worstUses(going.content, findings, place.id);
    pages[place.id] = uses;
    // Still keep the board's fixture, but no marks can be added without a finding.
    return going.seen.size === 0 ? [] : worstPages(going, states, place, uses);
  });
  const shown = await together(drawn.map((of) => together(of)));
  for (const [i, place] of going.places.entries())
    for (const keys of shown[i] ?? [])
      for (const one of going.seen.values())
        if (keys.has(one.id) && !one.worst.includes(place.id)) one.worst.push(place.id);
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
      const { fixture } = content.in(state.id);
      const rounds = (of: typeof fields) => roundsOf({ fixture, fields: of });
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
    await tryRound(going, states, r);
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
  const places = placesOf(design);
  const going: Going = {
    design,
    screen,
    content,
    control,
    places,
    bench: control.bench,
    ...{ before: new Map(), seen: new Map(), looks: new Map(), drawn: new Map(), shown: new Set(), early: [] },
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
    control.update({
      done: content.fields.length,
      findings,
      unseen,
      held: heldOf(content, broken, unseen, design.largestText),
    });
  } catch (error) {
    if (!(error instanceof Stopped)) throw error;
  } finally {
    await Promise.all(going.early);
  }
}
