/* One round of sets: every state and place is drawn, then each new problem is traced to a field and
   its size. One problem's pages are traced in order; different problems at the same time. */
import { lookKey, type LookFinding } from '../../../../frame/protocol.js';
import type { StateDef } from '../model.js';
import { blame, longestFit, type Shows } from './attribute.js';
import { atPlace, lookOn, noteShown, observedOf, onPage, showing, together, type Going, type Looked } from './going.js';
import type { Observed } from './observed.js';
import type { Place } from './places.js';
import { blamed, tell } from './progress.js';
import type { Round, Use } from './rounds.js';
import type { ScreenContent } from './screen.js';
import { pageKey } from './settle.js';

/** A set on a page. */
interface Tried {
  state: StateDef;
  place: Place;
  round: Round;
}

/** A problem a set shows that the designed page does not; `index` is its turn in the round. */
interface Hit extends Tried {
  found: LookFinding;
  index: number;
}

/** A break already traced, seen at another size. */
function alsoAt(known: Observed, place: Place, uses: readonly Use[]): void {
  if (!known.places.includes(place.id)) known.places.push(place.id);
  if (!known.seenIn.has(place.id)) known.seenIn.set(place.id, uses);
}

/** The size one value does it from; several together keep theirs. */
const fitOf = (content: ScreenContent, { use, together }: { use: Use; together: boolean }, shows: Shows) =>
  together ? { from: use.size || undefined, fits: undefined } : longestFit(content, use, shows);

/** The break as this page has it, when a field can be blamed. */
async function trace(going: Going, { found, state, place, round }: Hit, known: Observed | undefined) {
  const id = lookKey(found);
  const shows = showing(going, state, place, id);
  const culprit = await blame(going.content, found, round.uses, shows);
  if (!culprit) return undefined;
  const { use, uses, together, translated } = culprit;
  const one: Observed = {
    ...observedOf(found, state, place),
    ...{ field: use.field, value: use.value, uses, together, translated },
    // The length is not known yet.
    ...{ from: undefined, fits: undefined },
    places: [...new Set([place.id, ...(known?.places ?? [])])],
    seenIn: new Map([...(known?.seenIn ?? []), [place.id, round.uses]]),
  };
  if (!going.seen.has(id)) {
    const page = { uses, from: undefined, fits: undefined };
    blamed(going, { ...one, pages: new Map([[pageKey([one], place.id), page]]) });
  }
  return { ...one, ...(await fitOf(going.content, culprit, shows)) };
}

/** All of one problem's pages in the round; what it is now, and the turn that first traced it. */
async function follow(going: Going, id: string, hits: readonly Hit[]) {
  let known = going.seen.get(id);
  let first: number | undefined;
  for (const hit of hits) {
    // What a condition breaks by itself, and a value breaks without it, is the value's.
    if (known && !(known.value === 'demo' && hit.place.conditions.length === 0)) {
      alsoAt(known, hit.place, hit.round.uses);
      continue;
    }
    const one = await trace(going, hit, known);
    if (!one) continue;
    known = one;
    first ??= hit.index;
  }
  return known && first !== undefined ? { id, one: known, first } : undefined;
}

const fieldsOf = (round: Round) => round.uses.map((u) => u.field);

/** The round's pages, and by problem what they show that is new. */
async function looked(going: Going, tried: readonly Tried[]) {
  const pages = await together(
    tried.map(({ state, place, round }) =>
      onPage(going, { state, place, fixture: round.fixture }, (page) => lookOn(going, page, state, fieldsOf(round))),
    ),
  );
  const hits = new Map<string, Hit[]>();
  let index = 0;
  for (const [i, drawn] of pages.entries()) {
    if (!('answer' in drawn)) continue;
    const at = tried[i] as Tried;
    const before = going.before.get(atPlace(at.state, at.place)) ?? new Set();
    // A field the designed content leaves empty is on the page only once a set fills it.
    noteShown(going, at.state, fieldsOf(at.round), drawn.answer.rects);
    for (const found of drawn.answer.found) {
      const id = lookKey(found);
      if (before.has(id)) continue;
      hits.set(id, [...(hits.get(id) ?? []), { ...at, found, index: (index += 1) }]);
    }
  }
  return hits;
}

export async function tryRound(going: Going, states: readonly Looked[], r: number) {
  const tried = going.places.flatMap((place) =>
    states.flatMap(({ state, rounds, data }): Tried[] => {
      const round = (place.conditions.length > 0 ? data : rounds)[r];
      return round ? [{ state, place, round }] : [];
    }),
  );
  const hits = await looked(going, tried);
  const traced = await together([...hits].map(([id, of]) => follow(going, id, of)));
  // The last blamed are told now: from here their round takes them as settled, when it has ended.
  if (going.due) tell(going);
  // New problems are kept in the order their pages come in.
  const found = traced.flatMap((t) => t ?? []).sort((a, b) => a.first - b.first);
  for (const { id, one } of found) going.seen.set(id, one);
}
