/* Review's side panel: the shared screens tree with the theme of the screenshot, each state's mark
   and open comments, and under Needs you the states that wait, each with why. */
import { ChoiceOff, ListChoice } from '../../components/PanelChoice.js';
import { ScreenTree, type Since, type TreeScreen, type TreeState } from '../../components/ScreenTree.js';
import type { Steps } from '../../components/StateSteps.js';
import type { Group, Unit } from '../sides/pairing.js';
import { useComparison, useEarlier } from './compare/data.js';
import { useRevisionName } from './revisions.js';
import { STATUS_LABEL, type CaseReview, type Status } from './reviewState.js';
import { Message } from '../../components/Message.js';

export interface PanelTheme {
  list: { id: string; label: string; has: boolean }[];
  current: string | undefined;
  onPick: (id: string) => void;
}

interface RowsProps {
  groups: Group[];
  current: string | undefined;
  reviewOf: (caseId: string) => CaseReview;
  onPick: (unit: Unit) => void;
  /** Cases whose screenshots differ from the revision before. */
  changed?: ReadonlySet<string> | undefined;
}

const statusOfUnit = (reviewOf: RowsProps['reviewOf'], unit: Unit): Status =>
  unit.item ? reviewOf(unit.item.id).status : 'undecided';

const openOf = (reviewOf: RowsProps['reviewOf'], units: Unit[]) =>
  units.reduce((n, u) => n + (u.item ? reviewOf(u.item.id).open : 0), 0);

/** A screen's mark: its worst state's; approved only when every state is. */
function screenStatus(reviewOf: RowsProps['reviewOf'], units: Unit[]): Status {
  const all = units.map((u) => statusOfUnit(reviewOf, u));
  if (all.includes('changes')) return 'changes';
  if (all.includes('fixed')) return 'fixed';
  return all.length > 0 && all.every((s) => s === 'approved') ? 'approved' : 'undecided';
}

const stateOf = (props: RowsProps, unit: Unit): TreeState => ({
  key: unit.key,
  title: unit.title,
  current: unit.key === props.current,
  mark: statusOfUnit(props.reviewOf, unit),
  count: openOf(props.reviewOf, [unit]),
  note: unit.item ? undefined : 'not implemented',
  changed: unit.item && props.changed?.has(unit.item.id),
  onPick: () => props.onPick(unit),
});

function screenOf(props: RowsProps, group: Group): TreeScreen {
  const states = group.units.map((unit) => stateOf(props, unit));
  const open = group.units.some((u) => u.key === props.current);
  const [first] = group.units;
  return {
    id: group.id,
    title: group.title,
    open,
    mark: screenStatus(props.reviewOf, group.units),
    count: openOf(props.reviewOf, group.units),
    onPick: () => !open && first && props.onPick(first),
    changed: states.some((s) => s.changed),
    states,
  };
}

/** The states that wait for the reviewer: open comments, or fixed ones to check. */
const waitingIn = ({ groups, reviewOf }: Pick<RowsProps, 'groups' | 'reviewOf'>): Unit[] =>
  groups.flatMap((g) => g.units).filter((u) => ['changes', 'fixed'].includes(statusOfUnit(reviewOf, u)));

const whyOf = ({ open, fixed }: CaseReview) =>
  [open > 0 && `${open} open ${open === 1 ? 'comment' : 'comments'}`, fixed > 0 && `${fixed} fixed`]
    .filter(Boolean)
    .join(' · ');

function Waiting(props: RowsProps) {
  const { current, reviewOf, onPick } = props;
  const units = waitingIn(props);
  if (units.length === 0)
    return (
      <Message small>
        <p>Nothing needs you.</p>
      </Message>
    );
  return (
    <ul aria-label="Needs you">
      {units.map((unit) => (
        <li key={unit.key}>
          <button
            type="button"
            className="dz-st pn-q st-row"
            aria-current={unit.key === current}
            onClick={() => onPick(unit)}
          >
            <span className={`crumb-mark is-${statusOfUnit(reviewOf, unit)}`} aria-hidden="true" />
            <span>
              <span className="sr-only">{`${STATUS_LABEL[statusOfUnit(reviewOf, unit)]}, `}</span>
              <span className="dz-stname">{unit.name}</span>
              <span className="pn-why">{unit.item && whyOf(reviewOf(unit.item.id))}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Under the list: the comments on screens that are gone, and Export comments. */
function Foot(props: Pick<PanelProps, 'gone' | 'goneOpen' | 'onGone' | 'onExport'>) {
  const { gone = 0, goneOpen, onGone, onExport } = props;
  return (
    <div className="st-foot is-end">
      {gone > 0 && (
        <button type="button" className="dz-gone st-row" aria-expanded={goneOpen} onClick={onGone}>
          <span className="cm-dot" aria-hidden="true" />
          {gone === 1 ? '1 comment on a screen that is gone' : `${gone} comments on screens that are gone`}
        </button>
      )}
      {onExport && (
        <button type="button" className="btn ghost" onClick={onExport}>
          Export comments
        </button>
      )}
    </div>
  );
}

interface PanelProps extends Omit<RowsProps, 'changed'> {
  /** The revision on view, for Changed. */
  at: { project: string; revision: string };
  theme: PanelTheme;
  needs: boolean;
  onNeeds: (needs: boolean) => void;
  /** Open comments on screens the revision no longer has. */
  gone?: number;
  goneOpen?: boolean;
  onGone?: () => void;
  onExport?: () => void;
  steps: Steps;
}

/** The cases that differ from the revision before, by the installation's comparison; nothing when
    there is no revision before or it cannot be compared. */
function useSince({ project, revision }: PanelProps['at']) {
  const { previous } = useEarlier(project, revision);
  const name = useRevisionName(project);
  const compared = useComparison(project, previous?.id, revision);
  if (!previous || compared.isError) return { since: undefined, changed: undefined };
  const since: Since = { label: name(previous.id), settling: compared.isPending };
  return { since, changed: compared.data?.changedCases };
}

/** The shared screens tree with the screenshots' theme, marks and queue. */
export function ScreenPanel(props: PanelProps) {
  const { theme, needs, onNeeds, gone = 0 } = props;
  const { since, changed } = useSince(props.at);
  const rows: RowsProps = { ...props, changed };
  return (
    <ScreenTree
      screens={props.groups.map((group) => screenOf(rows, group))}
      selects={
        <>
          {theme.list.length > 1 && (
            <ListChoice
              label="Theme"
              icon="skins"
              value={theme.current ?? ''}
              choices={theme.list.filter((t) => t.has)}
              onPick={theme.onPick}
            />
          )}
          <ChoiceOff label="Content" icon="lines" why="it is of the design alone" />
        </>
      }
      needs={waitingIn(rows).length + gone}
      since={since}
      only={needs}
      onOnly={onNeeds}
      queue={<Waiting {...rows} />}
      foot={<Foot {...props} />}
      steps={props.steps}
    />
  );
}
