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

const statusOfUnit = (reviewOf: ListProps['reviewOf'], unit: Unit): Status =>
  unit.item ? reviewOf(unit.item.id).status : 'undecided';

const openOf = (reviewOf: ListProps['reviewOf'], units: Unit[]) =>
  units.reduce((n, u) => n + (u.item ? reviewOf(u.item.id).open : 0), 0);

/** A screen's mark: its worst state's; approved only when every state is. */
function screenStatus(reviewOf: ListProps['reviewOf'], units: Unit[]): Status {
  const all = units.map((u) => statusOfUnit(reviewOf, u));
  if (all.includes('changes')) return 'changes';
  if (all.includes('fixed')) return 'fixed';
  return all.length > 0 && all.every((s) => s === 'approved') ? 'approved' : 'undecided';
}

/** What holds of a unit; nothing of one with no screenshot. */
function factsOf(props: ListProps, { item }: Unit, changed: ReadonlySet<string> | undefined): Reason[] {
  if (!item) return [];
  const { status, open, fixed } = props.reviewOf(item.id);
  const facts: [Reason, boolean][] = [
    ['comment', open > 0],
    ['fixed', fixed > 0 || status === 'fixed'],
    ['changed', changed?.has(item.id) === true],
    ['undecided', status === 'undecided'],
  ];
  return facts.filter(([, holds]) => holds).map(([fact]) => fact);
}

/** A row says the first that holds, unless the case is approved. */
function stateOf(props: ListProps, unit: Unit, changed: ReadonlySet<string> | undefined): TreeState {
  const facts = factsOf(props, unit, changed);
  const status = statusOfUnit(props.reviewOf, unit);
  const [first] = status === 'approved' ? [] : facts;
  const shown = first && REASON_SHOWN[first];
  return {
    key: unit.key,
    title: unit.title,
    current: unit.key === props.current,
    mark: shown?.mark ?? status,
    count: openOf(props.reviewOf, [unit]),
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
    mark: screenStatus(props.reviewOf, group.units),
    count: openOf(props.reviewOf, group.units),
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
