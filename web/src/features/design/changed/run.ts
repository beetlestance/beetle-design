/** Read only the installation's comparisons. Missing final answers stay unknown. */
import { isKnown, keptUnder } from '../results.js';
import type { Plan, Unit } from './plan.js';
export function answerOf(project: string, name: string): boolean | undefined {
  const kept = keptUnder(project, name);
  return kept && (kept.result as { same: boolean }).same;
}

/** What is known of a state: `false` once any drawing differs, `true` when every one is the same,
    `null` when it could not be read, undefined while it is being found out. */
export function sameState(project: string, units: readonly Unit[]): boolean | null | undefined {
  let pending = false;
  let failed = false;
  for (const unit of units) {
    for (const { name } of unit.drawings) {
      const answer = answerOf(project, name);
      if (answer === false) return false;
      if (answer === true) continue;
      if (isKnown(project, name)) failed = true;
      else pending = true;
    }
  }
  if (pending) return undefined;
  return failed ? null : true;
}

/** What is known of a state held against each it could have been: `true` once any is the same,
    `false` when every one differs; else as `sameState`. */
export function sameAmong(project: string, against: readonly Unit[][]): boolean | null | undefined {
  const found = against.map((units) => sameState(project, units));
  if (found.includes(true)) return true;
  if (found.includes(undefined)) return undefined;
  return found.includes(null) ? null : false;
}

/** The new state's name says it is that one: moved there, even where it now looks different. */
const namedAfter = (state: string, was: { screen: string; state: string }) =>
  state === `${was.screen}-${was.state}` || state === (was.state === 'default' ? was.screen : was.state);

/** The `screen/state` of the earlier version that some state still is, or may be: not found to
    differ, or named after it. */
export function takenIn(project: string, plan: Plan): Set<string> {
  const all = [...plan.screens.values()].flatMap((screen) => [...screen.states.values()].flat());
  return new Set(
    all.flatMap((units) => {
      const [unit] = units;
      if (!unit) return [];
      const was = { screen: unit.from.screen.id, state: unit.from.state.id };
      const taken = namedAfter(unit.to.state.id, was) || sameState(project, units) !== false;
      return taken ? [`${was.screen}/${was.state}`] : [];
    }),
  );
}
