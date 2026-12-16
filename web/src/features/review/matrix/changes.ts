/* Matrix's Changed since (comparison plan, step 2): what each cell and row shows while the
   filter is on, and the removed captures' section. Pure, from the comparison index. */
import type { ChangeEntry, ChangeKind, CompareIndex } from '../compare/matching.js';
import type { Case, ReviewModel } from '../model.js';
import type { RemovedSection } from './layout.js';

/** What the grid needs to mark changes. */
export interface ChangesView {
  before: string;
  after: string;
  /** An After shot's change; no entry is unchanged. */
  kindOf: (shotId: string) => ChangeKind;
  kindsOf: CompareIndex['kindsOf'];
  /** A removed capture's thumbnail, from the Before revision once it has loaded. */
  thumbOf: (entry: ChangeEntry) => string | undefined;
  inAfter: (caseId: string) => boolean;
}

export function changesView(index: CompareIndex, model: ReviewModel, before: ReviewModel | undefined): ChangesView {
  return {
    before: index.before.label,
    after: index.after.label,
    kindOf: (id) => index.ofShot(id)?.kind ?? 'unchanged',
    kindsOf: index.kindsOf,
    thumbOf: (entry) => {
      const shot = entry.before && before?.shotById(entry.before.shot);
      return shot ? before?.picture(shot).thumbnail : undefined;
    },
    inAfter: (id) => model.caseById(id) !== undefined,
  };
}

/** The case a removed capture belongs to: After's, else Before's, else its id alone. */
function caseFor(id: string, model: ReviewModel, before: ReviewModel | undefined, section: string): Case {
  return (
    model.caseById(id) ?? before?.caseById(id) ?? { id, section, title: id, status: 'captured', expectedViewports: [] }
  );
}

/** Removed captures by case, in the index's order, kept to the cases the search allows. */
export function removedSection(
  index: CompareIndex,
  model: ReviewModel,
  before: ReviewModel | undefined,
  keep: (item: Case) => boolean,
): RemovedSection {
  const title = `Only in ${index.before.label}`;
  const byCase = new Map<string, ChangeEntry[]>();
  for (const e of index.removed) {
    const list = byCase.get(e.case);
    if (list) list.push(e);
    else byCase.set(e.case, [e]);
  }
  const cases = [...byCase].map(([id, entries]) => ({ item: caseFor(id, model, before, title), entries }));
  return { title, cases: cases.filter((c) => keep(c.item)) };
}

/** Row badges: "2 changed", "1 added"; for a removed row, its removed count. */
export function changeMarks(view: ChangesView, caseId: string, removed: boolean): [string, string][] {
  const kinds = view.kindsOf(caseId) ?? {};
  const order: ChangeKind[] = removed ? ['removed'] : ['changed', 'added', 'ambiguous'];
  return order.flatMap((k) => (kinds[k] ? [[`k-${k}`, `${kinds[k]} ${k}`] as [string, string]] : []));
}
