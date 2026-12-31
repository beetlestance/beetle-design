/* How a decision is stored in `design_decisions`, whose key is (project_id, screen): a whole screen's
   under the screen id, one state's under `screen/state`. Ids have no slash. A state approved along
   with a part keeps the decisions it replaced in its row, so that withdrawing puts them back. */
import type { DesignDecision } from '@beetle-design/contracts';

export const decisionKey = ({ screen, state }: { screen: string; state?: string | undefined }): string =>
  state === undefined ? screen : `${screen}/${state}`;

/** A row's body: the decision, and those it replaced, newest first. */
export type StoredDecision = DesignDecision & { before?: DesignDecision[] };

/** How many replaced decisions a row keeps. */
const kept = 5;

const asList = ({ before = [], ...decision }: StoredDecision): DesignDecision[] => [decision, ...before];

const asRow = ([decision, ...before]: DesignDecision[]): StoredDecision | undefined =>
  decision && (before.length > 0 ? { ...decision, before: before.slice(0, kept) } : decision);

/** The decision alone, as everything outside the store reads it. */
export function decisionOf(row: StoredDecision): DesignDecision {
  const decision = { ...row };
  delete decision.before;
  return decision;
}

/** The row of a decision that replaces another and can be withdrawn. */
export const placedOver = (decision: DesignDecision, replaced: StoredDecision | undefined): StoredDecision =>
  asRow([decision, ...(replaced ? asList(replaced) : [])]) ?? decision;

/** The row once the decisions that are `gone` are taken out of it: undefined when none is left, and the
    same object when it had none. */
export function withdrawnFrom(row: StoredDecision, gone: (decision: DesignDecision) => boolean) {
  const all = asList(row);
  const left = all.filter((decision) => !gone(decision));
  return left.length === all.length ? row : asRow(left);
}
