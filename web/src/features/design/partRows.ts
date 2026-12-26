/* States that one component or Stylesheet page alone changed are listed under that part while
   comparing (docs/system/web.md#changed-by-one-part): what each state and each part's row says. */
import type { DesignPartRef, DesignReviewResponse } from '@beetle-design/contracts';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { PartRow, TreeMark, TreeScreen, TreeState } from '../../components/screenRows.js';
import { useHeld } from './componentSection.js';
import { titleOf } from './model.js';
import { listed, partKey, standsOf } from './partStands.js';
import { carried, screenPath } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** The part the link puts on the stage (`part`, such as `component/button`). */
export function partOf(params: URLSearchParams): DesignPartRef | undefined {
  const [kind, name] = params.get('part')?.split('/') ?? [];
  return (kind === 'component' || kind === 'page') && name ? { kind, name } : undefined;
}

/** What comparing a part takes into the link. The tab of another view's panel does not go along. */
export function toPart(params: URLSearchParams, key: string) {
  const { against, way, panel } = Object.fromEntries(params);
  return { against, way, part: key, panel: panel === 'none' ? panel : undefined };
}

/** A state's row as it is listed here: under its one part, or saying which parts changed it.
    `fault` is what is wrong with the state, which is said either way. */
export function underParts(
  row: TreeState,
  review: DesignReviewResponse | undefined,
  { screen, fault }: { screen: string; fault: string | undefined },
): TreeState {
  const by = review?.partChanges.find((c) => c.screen === screen && c.state === row.key)?.by;
  if (!by || !(row.facts?.includes('changed') || row.unread)) return row;
  const [only, ...more] = by;
  if (only && more.length === 0) return { ...row, part: partKey(only), note: fault };
  const said = `changed by ${listed(by.map((ref) => titleOf(ref.name)))}`;
  return { ...row, note: fault ?? said, hint: said };
}

/** A part's mark: where it stands, else that it changed. */
const markOf = (status: string | undefined): TreeMark =>
  status === 'approved' || status === 'changes' || status === 'fixed' ? status : 'changed';

/** The parts some listed state is under, in the version's order. */
const partsUnder = (review: DesignReviewResponse, screens: TreeScreen[]) => {
  const counts = new Map<string, number>();
  for (const { states } of screens)
    for (const { part } of states) if (part !== undefined) counts.set(part, (counts.get(part) ?? 0) + 1);
  return review.parts.flatMap((ref) => {
    const count = counts.get(partKey(ref));
    return count === undefined ? [] : [{ ref, count }];
  });
};

/* Which rows are open, by project: kept from page to page. */
const opened = new Map<string, ReadonlySet<string>>();
const NONE: ReadonlySet<string> = new Set();

/** The parts' rows; none without `review`, which is given only where states are listed by part. */
export function usePartRows(
  { project }: ReadyWorkspace,
  screen: string,
  screens: TreeScreen[],
  review: DesignReviewResponse | undefined,
): PartRow[] {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [open, setOpen] = useHeld(opened, project, NONE);
  if (!review) return [];
  return partsUnder(review, screens).map(({ ref, count }) => {
    const key = partKey(ref);
    const status = standsOf(review, [ref])[0]?.status;
    return {
      key,
      title: titleOf(ref.name),
      mark: markOf(status),
      note: status === 'approved' ? 'approved' : `${count} ${count === 1 ? 'state' : 'states'}`,
      current: params.get('part') === key,
      open: open.has(key),
      onPick: () => void navigate(screenPath(project, screen) + carried(params, toPart(params, key))),
      onToggle: () => setOpen(new Set(open.has(key) ? [...open].filter((k) => k !== key) : [...open, key])),
    };
  });
}
