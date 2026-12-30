/* Where a flow stands: from the states it goes through and the interactions its steps make. It has no
   approval of its own (docs/system/designs.md#approving-interactions). Pure. */
import { interactionAt, walk } from '@beetle-design/contracts/interactions';
import { rolledUp, type TreeMark } from '../../components/screenRows.js';
import { viewing } from './actors.js';
import type { Design, Flow } from './model.js';
import type { Spot } from './moves.js';
import { stepOf } from './steps.js';

/** By interaction, its mark. */
export type Marks = ReadonlyMap<string, TreeMark>;

const walked = new WeakMap<Design, Map<Flow, ReturnType<typeof walk>>>();

/** A flow's places, walked once for a version. */
export function walkOf(design: Design, flow: Flow) {
  const mine = walked.get(design) ?? new Map<Flow, ReturnType<typeof walk>>();
  walked.set(design, mine);
  let found = mine.get(flow);
  if (!found) {
    const view = viewing(design, flow.actor ?? null);
    mine.set(flow, (found = walk(view.model, flow, view.actor)));
  }
  return found;
}

/** The interactions its steps make, each once. */
export function interactionsOfFlow(design: Design, flow: Flow): Set<string> {
  const { places } = walkOf(design, flow);
  const { model } = viewing(design, null);
  const names = (flow.steps ?? []).map((step, i) => places[i] && interactionAt(model, places[i], stepOf(step).do));
  return new Set(names.filter((name) => name !== undefined));
}

interface Marked {
  /** A state's mark; undefined where the list has none. */
  stateOf: (spot: Spot) => { mark?: TreeMark | undefined } | undefined;
  /** Undefined while they are not known. */
  marks: Marks | undefined;
  /** It cannot be walked to its end. */
  broken: boolean;
}

/** Its mark, from its states and interactions as a screen's is from its states. It is not approved while it
    cannot be walked or its interactions are not known; none where the list has no states. */
export function flowMark(design: Design, flow: Flow, { stateOf, marks, broken }: Marked) {
  const { places, arrived, stopped } = walkOf(design, flow);
  const states = places.map(stateOf);
  if (states.every((s) => s === undefined)) return undefined;
  // One whose control no state draws is not listed, so it cannot be approved.
  const made = [...interactionsOfFlow(design, flow)].flatMap((name) => marks?.get(name) ?? []);
  const mark = rolledUp([...states.map((s) => s?.mark), ...made]);
  const known = marks !== undefined && !broken && stopped === undefined && arrived;
  return mark === 'approved' && !known ? undefined : mark;
}
