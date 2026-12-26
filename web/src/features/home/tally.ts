/* What a card on Home says about a project, and which chips it is under. Counts come from the
   installation; only which states do not load is found in this browser. */
import { isExample, type Project } from './projectGroups.js';

export interface Tally {
  /** A design is decided by screen, a revision by state (case). */
  unit: 'screen' | 'state';
  total: number;
  approved: number;
  changes: number;
  fixed: number;
  none: number;
  /** Approved earlier and not yet compared with the newest version: not counted in `none`. */
  comparing: number;
  openComments: number;
  fixedComments: number;
}

/** A design's own review, else its newest revision's; nothing before the first revision. */
export function tallyOf({ design, latest }: Project): Tally | undefined {
  const counts = design ?? latest?.review;
  if (!counts) return undefined;
  const total = design ? design.screens : (latest?.summary.cases ?? 0);
  const { approved, changes, fixed, openComments, fixedComments } = counts;
  const comparing = design?.comparing ?? 0;
  const none = Math.max(0, total - approved - changes - fixed - comparing);
  const unit = design ? 'screen' : 'state';
  return { unit, total, approved, changes, fixed, none, comparing, openComments, fixedComments };
}

export const counted = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

const isApproved = (t: Tally) => t.total > 0 && t.approved === t.total;

/** The one thing to say when nothing else is in the way. */
function headline(t: Tally): string | undefined {
  if (t.changes === 0 && t.fixedComments > 0) return `Fixed, check it · ${counted(t.fixedComments, 'comment')}`;
  if (t.changes > 0 && t.none === 0) return `Changes requested on ${counted(t.changes, t.unit)}`;
  if (isApproved(t) && t.openComments === 0) return 'Approved';
  if (t.none === t.total && t.openComments === 0) return 'Not decided';
  return undefined;
}

function rest(t: Tally): string[] {
  const parts: string[] = [];
  if (t.none > 0 && !(t.none === t.total && t.openComments === 0))
    parts.push(`${t.none.toLocaleString()} of ${t.total.toLocaleString()} not decided`);
  if (t.comparing > 0) parts.push(`${counted(t.comparing, 'approval')} not compared yet`);
  if (t.openComments > 0) parts.push(counted(t.openComments, 'open comment'));
  if (t.fixedComments > 0) parts.push(`${counted(t.fixedComments, 'fixed comment')} to check`);
  return parts;
}

/** The card's status line. `broken`: how many of a design's states do not load. */
export function statusLine(t: Tally | undefined, broken: number | undefined): string {
  if (broken === undefined) return t ? (headline(t) ?? rest(t).join(' · ')) : '';
  const load = broken > 0 ? [`${counted(broken, 'state does', 'states do')} not load`] : [];
  if (!t) return [...load, 'No revision yet'].join(' · ');
  const one = broken === 0 ? headline(t) : undefined;
  return one ?? [...load, ...rest(t)].join(' · ');
}

const filterTests = {
  all: () => true,
  // Waiting for a person: a fix to check, or something not decided. An example waits for nobody.
  needs: (p: Project, t?: Tally) =>
    !isExample(p) && !!t && (t.fixed > 0 || t.fixedComments > 0 || t.none > 0 || t.comparing > 0),
  changes: (p: Project, t?: Tally) => !isExample(p) && !!t && t.changes > 0,
  approved: (p: Project, t?: Tally) => !isExample(p) && !!t && isApproved(t),
  examples: (p: Project) => isExample(p),
} satisfies Record<string, (project: Project, tally?: Tally) => boolean>;

export type Filter = keyof typeof filterTests;

export const filters: readonly { key: Filter; label: string; none: string }[] = [
  { key: 'all', label: 'All', none: 'No projects yet.' },
  { key: 'needs', label: 'Needs you', none: 'No project needs you.' },
  { key: 'changes', label: 'Changes requested', none: 'No project has changes requested.' },
  { key: 'approved', label: 'Approved', none: 'No project is approved.' },
  { key: 'examples', label: 'Examples', none: 'There is no example here.' },
];

export const under = (filter: Filter, project: Project): boolean => filterTests[filter](project, tallyOf(project));
