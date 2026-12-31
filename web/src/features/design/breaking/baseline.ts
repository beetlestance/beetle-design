/* The pages as designed, looked at first: what each has already is not news later, and what a
   condition breaks by itself is put on the field it breaks. */
import { lookKey, type LookFinding } from '../../../../frame/protocol.js';
import type { StateDef } from '../model.js';
import { batches } from '../checkBatches.js';
import {
  atPlace,
  lookOn,
  noteShown,
  observedOf,
  onPage,
  together,
  type Going,
  type Looked,
  type Seen,
} from './going.js';
import { fieldOn } from './near.js';
import type { Place } from './places.js';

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

type Drawn = { failure: string } | { answer: Seen };

interface Baseline {
  looked: Looked;
  failed: string | null;
  plain: Map<string, Set<string>>;
  breaks: { found: LookFinding; place: Place }[];
  /** By place id. */
  pages: Map<string, Drawn>;
}

const names = (going: Going) => going.content.fields.map((f) => f.name);

async function draw(going: Going, row: Baseline, place: Place) {
  const { state } = row.looked;
  // Where the fields are is asked of the pages without a condition only.
  const wanted = place.conditions.length ? [] : names(going);
  row.pages.set(place.id, await onPage(going, { state, place }, (page) => lookOn(going, page, state, wanted)));
}

/** A condition compares only with the unmodified content at the same dimensions in this state. */
function baselineAt(going: Going, row: Baseline, place: Place) {
  const { state } = row.looked;
  const drawn = row.pages.get(place.id) as Drawn;
  if ('failure' in drawn) return void (row.failed = drawn.failure);
  const { found, rects } = drawn.answer;
  const keys = new Set(found.map(lookKey));
  const size = place.width + 'x' + place.height;
  if (!place.conditions.length) {
    row.plain.set(size, keys);
    going.before.set(atPlace(state, place), keys);
    noteShown(going, state, names(going), rects);
    return;
  }
  const plain = row.plain.get(size) ?? new Set<string>();
  for (const f of found) if (!plain.has(lookKey(f))) row.breaks.push({ found: f, place });
  going.before.set(atPlace(state, place), new Set([...plain, ...keys]));
}

/** Measure each original page once, then put them together a batch of states at a time, place by
    place, and replay findings in state order so the same field gets the first break. */
export async function baseline(going: Going, states: Looked[]): Promise<Looked[]> {
  const rows = states.map((looked): Baseline => ({
    looked,
    failed: null,
    plain: new Map(),
    breaks: [],
    pages: new Map(),
  }));
  // A place at a time, so that a page changes its size seldom.
  await together(going.places.flatMap((place) => rows.map((row) => draw(going, row, place))));
  const loads: Looked[] = [];
  let failed: string | null = null;
  for (const batch of batches(rows, (row) => row.looked.state.id)) {
    for (const place of going.places) {
      for (const row of batch) if (row.failed === null) baselineAt(going, row, place);
    }
    for (const row of batch) {
      for (const { found, place } of row.breaks) ownBreak(going, found, row.looked.state, place);
      if (row.failed === null) loads.push(row.looked);
      else failed = row.failed;
    }
  }
  if (loads.length === 0 && failed !== null) throw new Error(`The screen does not load as it is: ${failed}`);
  return loads;
}
