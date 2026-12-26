/* The side panel of a design's Review: theme and content, then every screen with its states, and
   the comments on screens that are gone. In a project with screenshots too, the cases of a screen
   that the design does not have follow its states. */
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { ListChoice } from '../../components/PanelChoice.js';
import { countWaiting, ScreenTree, type TreeScreen, type TreeState } from '../../components/ScreenTree.js';
import type { Steps } from '../../components/StateSteps.js';
import { useDirections } from '../directions/data.js';
import { useSeen } from '../directions/sameVariants.js';
import { useChangedHere } from './changed/context.js';
import type { Verdict } from './changed/useChanged.js';
import { changing, variantsSaid } from '../directions/model.js';
import { useSides } from '../sides/context.js';
import type { Group } from '../sides/pairing.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { useDesignReview } from './reviewData.js';
import { needsYou, standingsOf } from './standing.js';
import { ContentSelect } from './breakUi/ContentSelect.js';
import { comboKey } from './useCoverage.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export interface RailProps {
  workspace: ReadyWorkspace;
  /** The screen on view. */
  screen: string;
  /** Its state on view, or a case the design does not have. */
  current: string;
  /** The panel of comments on gone screens is open. */
  goneOpen?: boolean;
  onGone?: () => void;
  onPick?: ((state: StateDef) => void) | undefined;
  steps?: Steps | undefined;
}

/** Theme and content, for what is drawn. */
export function Selects({ workspace }: Pick<RailProps, 'workspace'>) {
  const [params, change] = useQueryChange();
  const { file } = workspace.design;
  const look = lookOf(workspace.design, params, useTheme());
  return (
    <>
      {file.skins.length > 1 && (
        <ListChoice
          label="Theme"
          icon="skins"
          value={look.skin.id}
          choices={file.skins}
          onPick={(skin) => change({ skin })}
        />
      )}
      <ContentSelect design={workspace.design} profile={look.profile.id} />
    </>
  );
}

/** One that could not be compared is not said to have changed. */
const whyLapsed = (verdict: Verdict | undefined) =>
  verdict === 'unread' ? 'not compared since approved' : 'changed since approved';

/** The rows of the tree: the design's screens, then those only the implementation has. */
function useRows(props: RailProps, standings: ReturnType<typeof standingsOf>, unheld: string[]) {
  const { workspace, screen, current, onPick } = props;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const sides = useSides();
  const { since, approvals } = useChangedHere();
  // An approval that may yet carry is not asked for again: only one that was found not to.
  const lapsed = new Set(unheld.filter((id) => ['differs', 'unread'].includes(approvals.get(id) ?? 'differs')));
  // Which screens have variants changes seldom.
  const variants = useDirections(workspace.project, { every: 10_000 }).data?.directions ?? [];
  const seen = useSeen(workspace.project, workspace.answer.head.id);
  const go = (id: string, change: Record<string, string>) => {
    const panel = params.get('panel');
    void navigate(screenPath(workspace.project, id) + carried(params, panel ? { ...change, panel } : change));
  };
  const fails = (at: ScreenDef, state: StateDef) =>
    at.profiles.some((p) => workspace.coverage.results.get(comboKey(at.id, state.id, p))?.ok === false);
  const extra = (group: Group | undefined): TreeState[] =>
    (group?.units.filter((u) => u.ref === undefined) ?? []).map((u) => ({
      key: u.key,
      title: u.title,
      current: u.key === current,
      note: 'not in the design',
      onPick: () => go(group?.id ?? screen, { case: u.key }),
    }));
  const state = (at: ScreenDef, s: StateDef): TreeState => {
    const failed = fails(at, s);
    const { status, open } = standings.state(at.id, s.id, failed);
    const changed = since?.screens.get(at.id)?.has(s.id);
    return {
      key: s.id,
      title: stateName(s.id),
      current: at.id === screen && s.id === current,
      mark: status,
      count: open,
      note: failed ? 'fails' : since?.unread.has(`${at.id}/${s.id}`) ? 'not compared' : undefined,
      unread: since?.unread.has(`${at.id}/${s.id}`),
      changed,
      onPick: () => {
        if (at.id !== screen || !onPick) return go(at.id, { state: s.id });
        onPick(s);
      },
    };
  };
  const own = workspace.design.screens.map((at): TreeScreen => {
    const whole = standings.screen(at.id);
    const differing = changing(variants, at.id, (d, id) => seen(d, id)?.same === true);
    return {
      id: at.id,
      title: at.title,
      tag: differing > 0 ? variantsSaid(differing) : undefined,
      open: at.id === screen,
      mark: whole.status,
      count: whole.open,
      needs: needsYou(whole) || lapsed.has(at.id),
      why: lapsed.has(at.id) ? whyLapsed(approvals.get(at.id)) : undefined,
      changed: since?.screens.has(at.id),
      onPick: () => go(at.id, {}),
      states: [...at.states.map((s) => state(at, s)), ...extra(sides.pairing?.groups.find((g) => g.id === at.id))],
    };
  });
  const others = (sides.pairing?.groups.filter((g) => !g.designed) ?? []).map((group): TreeScreen => {
    const first = group.units[0];
    return {
      id: group.id,
      title: group.title,
      open: group.id === screen,
      note: 'not in the design',
      onPick: () => go(group.id, first ? { case: first.key } : {}),
      states: extra(group),
    };
  });
  return [...own, ...others];
}

export function GoneLine(props: { count: number; open: boolean; onOpen: () => void }) {
  const { count, open, onOpen } = props;
  return (
    <div className="st-foot">
      <button type="button" className="dz-gone st-row" aria-expanded={open} onClick={onOpen}>
        <span className="cm-dot" aria-hidden="true" />
        {count === 1 ? '1 comment on a screen that is gone' : `${count} comments on screens that are gone`}
      </button>
    </div>
  );
}

export function DesignRail(props: RailProps) {
  const { workspace, goneOpen = false, onGone } = props;
  const review = useDesignReview(workspace.project).data;
  const { since } = useChangedHere();
  const standings = standingsOf(workspace.design, review);
  const rows = useRows(props, standings, review?.lapsed ?? []);
  const gone = standings.gone.length;
  return (
    <ScreenTree
      screens={rows}
      selects={<Selects {...props} />}
      needs={countWaiting(rows) + gone}
      since={since && { ...since, unread: since.unread.size > 0 }}
      foot={gone > 0 && onGone && <GoneLine count={gone} open={goneOpen} onOpen={onGone} />}
      steps={props.steps}
    />
  );
}
