/* Which states may differ, by what their drawings can read alone: no page is opened. A state whose
   drawings read the same in both versions is the same; what is left is drawn to be sure. */
import { setImmediate } from 'node:timers/promises';
import type { Channel } from '@beetle-design/contracts/render';
import { checkDesignResults, type DesignResults } from '@beetle-design/contracts';
import { drawingOf, type Drawing, type planOf, type Unit } from '../../web/renderer.js';
import { DrawingFailed } from './chrome.js';
import { clocked, count, timed } from './meter.js';
import type { Target } from './preview.js';
import { surfaceKey } from './surface.js';

/** One drawing of a state to be held against the same of the earlier version. `group` is all of the
    state's: one that differs settles them. */
export type Step = { unit: Unit; drawing: Drawing; group: Unit[] };
export type Side = 'from' | 'to';
export type ScreenPlan = ReturnType<typeof planOf>['screens'] extends Map<string, infer Plan> ? Plan : never;
type Answer = { same: boolean; hidden?: boolean };
type Tell = (name: string, result: Answer | { may: number }) => Promise<void>;

/** One side of a step: what its page is drawn from, and the name of that. */
export function sideOf({ unit, drawing: { viewport } }: Omit<Step, 'group'>, side: Side) {
  const { profile, skin } = unit;
  const at: Target = { ...unit[side], profile, skin, viewport };
  return clocked('payload', () => {
    const page = drawingOf(at.design, at);
    if (!page.ok) throw new DrawingFailed('Invalid page');
    return { at, payload: page.payload, inputs: surfaceKey(page.payload, viewport, at) };
  });
}

/** In one lookup, as the backend takes. */
const ASKED = 128;

async function known(wire: Channel, names: string[]) {
  const found = new Map<string, DesignResults['results'][number]['result']>();
  for (let i = 0; i < names.length; i += ASKED) {
    const answer = await timed('backend', async () => {
      await wire.send({ names: names.slice(i, i + ASKED) });
      return checkDesignResults(await wire.read());
    });
    if (!answer.ok) throw new Error('Invalid answers');
    for (const { name, result } of answer.value.results) found.set(name, result);
  }
  return found;
}

/** Whether a unit's drawings read the same in both versions: at every size and in every theme when in one. */
function alike(unit: Unit) {
  const [drawing] = unit.drawings;
  if (!drawing) return true;
  try {
    return sideOf({ unit, drawing }, 'from').inputs === sideOf({ unit, drawing }, 'to').inputs;
  } catch (error) {
    // Found again, and counted, where it is drawn.
    if (error instanceof DrawingFailed) return false;
    throw error;
  }
}

export interface Sorted {
  /** To be drawn. */
  drawn: Step[];
  /** The same by what they read, and not drawn. */
  same: Step[];
}

/** Sorts a screen's states and tells at once those that are the same, then that the rest may differ.
    `hidden` gathers the states already found to hide a change. */
export async function sortScreen(
  wire: Channel,
  plan: ScreenPlan,
  { tell, hidden }: { tell: Tell; hidden: Set<Unit[]> },
): Promise<Sorted> {
  const states = [...plan.states.values()];
  const names = states.flatMap((groups) => groups.flat().flatMap((unit) => unit.drawings.map((d) => d.name)));
  const existing = await known(wire, [plan.sorted, ...names]);
  count('drawingsKnown', existing.size - (existing.has(plan.sorted) ? 1 : 0));
  const out: Sorted = { drawn: [], same: [] };
  const answerOf = (name: string) => existing.get(name) as Answer | undefined;
  const sortGroup = async (group: Unit[]) => {
    const all = group.flatMap((unit) => unit.drawings.map((drawing) => ({ unit, drawing, group })));
    const answers = all.map(({ drawing }) => answerOf(drawing.name));
    if (answers.some((a) => a?.hidden)) hidden.add(group);
    if (answers.some((a) => a?.same === false)) return false;
    const left = all.filter((_, i) => !answers[i]);
    if (left.length === 0) return false;
    // Let a request that came meanwhile have its turn.
    await setImmediate();
    // What a drawing reads does not depend on its theme, so each content is asked about once.
    const asked = new Map<string, boolean>();
    let may = false;
    for (const step of left) {
      const { profile } = step.unit;
      const same = asked.get(profile) ?? alike(step.unit);
      asked.set(profile, same);
      out[same ? 'same' : 'drawn'].push(step);
      may ||= !same;
      if (same) await tell(step.drawing.name, { same: true });
    }
    return may;
  };
  let may = 0;
  for (const groups of states) {
    let some = false;
    for (const group of groups) some = (await sortGroup(group)) || some;
    if (some) may += 1;
  }
  count('sameInputs', out.same.length);
  if (!existing.has(plan.sorted)) await tell(plan.sorted, { may });
  return out;
}
