/* The rows of Review's side panel, one a state with what holds of it, their filter and the way through
   what it leaves. */
import { useNextToApprove } from '../../components/approveNext.js';
import {
  choiceIn,
  countOf,
  nextState,
  pickChoice,
  REASON_SHOWN,
  stepsThrough,
  type Choice,
  type Reason,
  type Since,
  type TreeScreen,
  type TreeState,
} from '../../components/screenRows.js';
import type { Group, Unit } from '../sides/pairing.js';
import { useComparison, useEarlier } from './compare/data.js';
import type { DesignCounts } from './against/useDesignCounts.js';
import type { CaseReview, Status } from './reviewState.js';
import { useRevisionName } from './revisions.js';

export const CASE_CHOICES: Reason[] = ['comment', 'fixed', 'changed', 'undecided'];

interface ListProps {
  project: string;
  /** The revision on view, for Changed. */
  revision: string;
  groups: Group[];
  current: string | undefined;
  reviewOf: (caseId: string) => CaseReview;
  /** While comparing with the design, its comments on a state count too. */
  designOf: DesignCounts;
  onPick: (unit: Unit) => void;
  filter: Choice;
  setFilter: (filter: Choice) => void;
}

/** The cases that differ from the revision before, by the installation's comparison; nothing when
    there is no revision before or it cannot be compared. */
function useSince({ project, revision }: ListProps) {
  const { previous } = useEarlier(project, revision);
  const name = useRevisionName(project);
  const compared = useComparison(project, previous?.id, revision);
  if (!previous || compared.isError) return { since: undefined, changed: undefined };
  const since: Since = { label: name(previous.id), settling: compared.isPending };
  return { since, changed: compared.data?.changedCases };
}

type Reviews = Pick<ListProps, 'reviewOf' | 'designOf'>;

/** The unit's status; with comments of the design's on it, what they ask for unless it is approved. */
function statusOfUnit({ reviewOf, designOf }: Reviews, { item, ref }: Unit): Status {
  const status = item ? reviewOf(item.id).status : 'undecided';
  if (status === 'approved' || status === 'changes') return status;
  const { open, fixed } = designOf(ref);
  if (open > 0) return 'changes';
  return fixed > 0 ? 'fixed' : status;
}

/** The open comments, the design's once for the cases that share a state. */
const openOf = ({ reviewOf, designOf }: Reviews, units: Unit[]) =>
  units.reduce((n, u) => n + (u.item ? reviewOf(u.item.id).open : 0), 0) +
  [...new Set(units.map((u) => u.ref))].reduce((n, ref) => n + designOf(ref).open, 0);

/** A screen's mark: its worst state's; approved only when every state is. */
function screenStatus(reviews: Reviews, units: Unit[]): Status {
  const all = units.map((u) => statusOfUnit(reviews, u));
  if (all.includes('changes')) return 'changes';
  if (all.includes('fixed')) return 'fixed';
  return all.length > 0 && all.every((s) => s === 'approved') ? 'approved' : 'undecided';
}

/** A state no case shows: nothing to decide there. */
const NO_REVIEW = { status: undefined, open: 0, fixed: 0 };

/** What holds of a unit; of one with no screenshot, only the design's comments. */
function factsOf(props: ListProps, { item, ref }: Unit, changed: ReadonlySet<string> | undefined): Reason[] {
  const { status, open, fixed } = item ? props.reviewOf(item.id) : NO_REVIEW;
  const design = props.designOf(ref);
  const facts: [Reason, boolean][] = [
    ['comment', open + design.open > 0],
    ['fixed', fixed + design.fixed > 0 || status === 'fixed'],
    ['changed', item !== undefined && changed?.has(item.id) === true],
    ['undecided', status === 'undecided'],
  ];
  return facts.filter(([, holds]) => holds).map(([fact]) => fact);
}

/** A row says the first that holds, unless the case is approved. */
function stateOf(props: ListProps, unit: Unit, changed: ReadonlySet<string> | undefined): TreeState {
  const facts = factsOf(props, unit, changed);
  const status = statusOfUnit(props, unit);
  const [first] = status === 'approved' ? [] : facts;
  const shown = first && REASON_SHOWN[first];
  return {
    key: unit.key,
    title: unit.title,
    current: unit.key === props.current,
    mark: shown?.mark ?? status,
    count: openOf(props, [unit]),
    note: unit.item ? shown?.word : 'no screenshot',
    facts,
    onPick: () => props.onPick(unit),
  };
}

function screenOf(props: ListProps, group: Group, changed: ReadonlySet<string> | undefined): TreeScreen {
  const open = group.units.some((u) => u.key === props.current);
  const [first] = group.units;
  return {
    id: group.id,
    title: group.title,
    open,
    mark: screenStatus(props, group.units),
    count: openOf(props, group.units),
    onPick: () => !open && first && props.onPick(first),
    states: group.units.map((unit) => stateOf(props, unit, changed)),
  };
}

export function useCaseList(props: ListProps) {
  const { since, changed } = useSince(props);
  const screens = props.groups.map((group) => screenOf(props, group, changed));
  const choice = choiceIn(screens, props.filter, since);
  useNextToApprove(nextState(screens, choice)?.onPick);
  /** All, or else what has open comments, or a fix to check. */
  const toggle = () => {
    const to = (['comment', 'fixed'] as const).find((c) => countOf(screens, c) > 0);
    if (choice !== 'all') props.setFilter('all');
    else if (to) pickChoice(screens, to, props.setFilter);
  };
  return {
    screens,
    since,
    choice,
    onChoice: props.setFilter,
    toggle,
    /** Undefined unfiltered: previous and next are then the view's own. */
    steps: choice === 'all' ? undefined : stepsThrough(screens, choice, false),
  };
}

export type CaseList = ReturnType<typeof useCaseList>;
