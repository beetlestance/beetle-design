/* The side panel of a design's Review: theme and content, then every screen with its states, why
   each waits, and the comments on screens that are gone. In a project with screenshots too, the
   cases of a screen that the design does not have follow its states. */
import { onAScreen, type DesignReviewResponse } from '@beetle-design/contracts';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { ListChoice } from '../../components/PanelChoice.js';
import { ScreenTree } from '../../components/ScreenTree.js';
import {
  REASON_SHOWN,
  stepsThrough,
  type Reason,
  type TreeScreen,
  type TreeState,
} from '../../components/screenRows.js';
import type { Steps } from '../../components/StateSteps.js';
import { useDirections } from '../directions/data.js';
import { useSeen } from '../directions/sameVariants.js';
import { useChangedHere } from './changed/context.js';
import { changing, variantsSaid } from '../directions/model.js';
import { useSides } from '../sides/context.js';
import type { Group } from '../sides/pairing.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { byParts, changedBy } from './partStands.js';
import { useDesignReview } from './reviewData.js';
import { standingsOf, type Standing, type Stood } from './standing.js';
import { ContentSelect } from './breakUi/ContentSelect.js';
import { useRail } from './useRail.js';
import { NO_WAY, useNoWay } from './ways.js';
import type { Play } from './usePlay.js';
import { comboKey, useFailures } from './useCoverage.js';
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
  /** Play, while it is on. */
  playing?: Play | undefined;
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

const CHOICES: Reason[] = ['comment', 'fixed', 'changed', 'again', 'undecided'];

/** What holds of a state. A lapsed state that did not change itself is to be approved again. */
function factsOf({ status, open, fixed }: Stood, differs: boolean, lapsed: boolean): Reason[] {
  const facts: [Reason, boolean][] = [
    ['comment', open > 0],
    ['fixed', fixed],
    ['changed', differs],
    ['again', lapsed && !differs],
    ['undecided', status === 'undecided' && !lapsed],
  ];
  return facts.filter(([, holds]) => holds).map(([fact]) => fact);
}

/** Whether a state is found to differ, and whether its approval did not carry. One whose approval
    holds although components or pages changed it (`by`) stays listed under Changed. */
function heldOf(
  { since, approvals }: ReturnType<typeof useChangedHere>,
  review: DesignReviewResponse | undefined,
  { screen, state }: { screen: string; state: string },
) {
  const by = changedBy(review, screen, state);
  const key = `${screen}/${state}`;
  // An approval that may yet carry is not asked for again: only one that was found not to.
  const lapsed =
    review?.lapsedStates[screen]?.includes(state) === true && !['comparing', 'same'].includes(approvals.get(key) ?? '');
  // A state whose approval lapsed is held against what was approved.
  const differs =
    by !== undefined ||
    (lapsed && approvals.has(key) ? approvals.get(key) === 'differs' : since?.screens.get(screen)?.has(state) === true);
  return { differs, lapsed, by };
}

/** What the list says of the comparing. A state approved earlier is listed only once it is held against
    what was approved, unless the installation knows already that the approval holds. */
function railSince({ since, approvals }: ReturnType<typeof useChangedHere>, review: DesignReviewResponse | undefined) {
  if (!since) return undefined;
  const waiting = new Set(since.waiting);
  for (const [screen, states] of Object.entries(review?.lapsedStates ?? {}))
    for (const state of states)
      if (approvals.get(`${screen}/${state}`) === 'comparing') waiting.add(`${screen}/${state}`);
  const settling = since.settling || waiting.size > 0;
  return { ...since, settling, waiting: waiting.size, unread: since.unread.size > 0 };
}

/** A state's mark and the words at its right: the first that holds, unless it is approved, then what
    is off about it. */
function shownAs(status: Standing, facts: Reason[], off: string | undefined) {
  const [first] = status === 'approved' ? [] : facts;
  const shown = first && REASON_SHOWN[first];
  const note = [shown?.word, off].filter(Boolean).join(' · ');
  return { mark: shown?.mark ?? status, note: note || undefined, facts };
}

/** What a screen is listed under by itself, where none of its states is: comments on states it no
    longer has, or a change that is in none of them. */
function ownOf({ open, fixed }: Stood, differing: Set<string> | undefined): Reason[] {
  return [
    ...(open > 0 ? ['comment' as const] : []),
    ...(fixed ? ['fixed' as const] : []),
    ...(differing?.size === 0 ? ['changed' as const] : []),
  ];
}

/** Comparing goes along too, with no change in the files chosen over the state picked. */
function comparingIn(params: URLSearchParams) {
  const against = params.get('against') ?? undefined;
  return against === undefined ? {} : { against, way: params.get('way') ?? undefined, sel: 'none' };
}

/** The panel and Inspect, which go along to the next screen; a component's uses are its own tab. */
function keptOf(params: URLSearchParams) {
  const panel = params.get('panel') === 'uses' ? undefined : (params.get('panel') ?? undefined);
  return { panel, inspect: params.get('inspect') ?? undefined };
}

/** What is off about a state, the worst first. */
const faultOf = (failed: boolean, unread: boolean | undefined, unled: boolean) =>
  failed ? 'fails' : unread ? 'not compared' : unled ? NO_WAY : undefined;

/** The rows of the tree: the design's screens, then those only the implementation has. */
function useRows(
  props: RailProps,
  standings: ReturnType<typeof standingsOf>,
  review: DesignReviewResponse | undefined,
) {
  const { workspace, screen, current, onPick } = props;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const sides = useSides();
  const changed = useChangedHere();
  const { since } = changed;
  // Which screens have variants changes seldom.
  const variants = useDirections(workspace.project, { every: 10_000 }).data?.directions ?? [];
  const seen = useSeen(workspace.project, workspace.answer.head.id);
  const go = (id: string, change: Record<string, string>) => {
    const kept = keptOf(params);
    void navigate(screenPath(workspace.project, id) + carried(params, { ...kept, ...comparingIn(params), ...change }));
  };
  const failures = useFailures(workspace.coverage);
  const fails = (at: ScreenDef, state: StateDef) =>
    at.profiles.some((p) => failures.get(comboKey(at.id, state.id, p))?.ok === false);
  const extra = (group: Group | undefined): TreeState[] =>
    (group?.units.filter((u) => u.ref === undefined) ?? []).map((u) => ({
      key: u.key,
      title: u.title,
      current: u.key === current,
      note: 'not in the design',
      onPick: () => go(group?.id ?? screen, { case: u.key }),
    }));
  const noWay = useNoWay(workspace.project, workspace.design);
  const state = (at: ScreenDef, s: StateDef): TreeState => {
    const failed = fails(at, s);
    const stood = standings.state(at.id, s.id, failed);
    const unread = since?.unread.has(`${at.id}/${s.id}`);
    const { differs, lapsed, by } = heldOf(changed, review, { screen: at.id, state: s.id });
    const fault = faultOf(failed, unread, noWay.states.has(`${at.id}/${s.id}`));
    const row: TreeState = {
      key: s.id,
      title: stateName(s.id),
      current: at.id === screen && s.id === current,
      ...shownAs(stood.status, factsOf(stood, differs, lapsed), fault ?? by),
      count: stood.open,
      blocked: failed,
      unread,
      onPick: () => {
        if (at.id !== screen || !onPick) return go(at.id, { state: s.id });
        onPick(s);
      },
    };
    return byParts(row, review, { screen: at.id, fault });
  };
  const own = workspace.design.screens.map((at): TreeScreen => {
    const whole = standings.screen(at.id);
    const differing = changing(variants, at.id, (d, id) => seen(d, id)?.same === true);
    return {
      id: at.id,
      title: at.title,
      group: at.group,
      tag: differing > 0 ? variantsSaid(differing) : undefined,
      open: at.id === screen,
      mark: whole.status,
      count: whole.open,
      own: ownOf(whole, since?.screens.get(at.id)),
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

export function GoneLine(props: { count: number; open: boolean; onOpen: () => void; parts?: boolean }) {
  const { count, open, onOpen, parts = false } = props;
  return (
    <div className="st-foot">
      <button type="button" className="dz-gone st-row" aria-expanded={open} onClick={onOpen}>
        <span className="cm-dot" aria-hidden="true" />
        {count === 1
          ? `1 comment on a ${parts ? 'component' : 'screen'} that is gone`
          : `${count} comments on ${parts ? 'screens or components' : 'screens'} that are gone`}
      </button>
    </div>
  );
}

/** The panel's rows, filter and way through them, held by the view so that the keys have them with
    the panel away. Unfiltered, previous and next are the view's own. */
export function useDesignList(props: RailProps) {
  const review = useDesignReview(props.workspace.project).data;
  const changed = useChangedHere();
  const standings = standingsOf(props.workspace.design, review);
  const screens = useRows(props, standings, review);
  const rail = useRail(props.workspace, screens, railSince(changed, review), props.playing);
  const { choice } = rail;
  const { query } = rail.find;
  const whole = choice === 'all' && !query.trim();
  // Compare picks a state and has no steps of its own, where `j` and `k` walk the changes instead.
  const walked = !props.steps && props.onPick !== undefined;
  const through = walked || (!whole && props.steps !== undefined);
  const own = through ? { ...stepsThrough(screens, choice, true, query), keyless: walked } : props.steps;
  const list = { ...rail, screens, steps: rail.steps ?? own };
  const goneParts = standings.gone.some((p) => !onAScreen(p.comment));
  return { ...list, gone: standings.gone.length, goneParts };
}

type ListProps = Pick<RailProps, 'workspace' | 'goneOpen' | 'onGone'> & { list: ReturnType<typeof useDesignList> };

export function DesignRailOf({ workspace, goneOpen = false, onGone, list }: ListProps) {
  const { gone, goneParts, ...tree } = list;
  return (
    <ScreenTree
      {...tree}
      of={workspace.project}
      choices={CHOICES}
      selects={<Selects workspace={workspace} />}
      foot={gone > 0 && onGone && <GoneLine count={gone} open={goneOpen} onOpen={onGone} parts={goneParts} />}
    />
  );
}

/** For a view with no keys of its own for the list. */
export function DesignRail(props: RailProps) {
  return <DesignRailOf {...props} list={useDesignList(props)} />;
}
