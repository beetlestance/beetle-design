/* The side panel of a design's Review: theme and content, then every screen with its states, and
   the comments on screens that are gone. In a project with screenshots too, the cases of a screen
   that the design does not have follow its states. */
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { ListChoice } from '../../components/PanelChoice.js';
import { countWaiting, ScreenTree, type TreeScreen, type TreeState } from '../../components/ScreenTree.js';
import { useSides } from '../sides/context.js';
import type { Group } from '../sides/pairing.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { useDesignReview } from './reviewData.js';
import { needsYou, standingsOf } from './standing.js';
import { ContentSelect } from './breakUi/ContentSelect.js';
import { comboKey } from './useCoverage.js';
import { useSheet } from './useSheet.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export interface RailProps {
  workspace: ReadyWorkspace;
  /** The screen on view. */
  screen: string;
  /** Its state on view, or a case the design does not have. */
  current: string;
  /** The states a direction added or changed. */
  changed?: Set<string> | undefined;
  /** The panel of comments on gone screens is open. */
  goneOpen?: boolean;
  onGone?: () => void;
  onPick?: ((state: StateDef) => void) | undefined;
  open: boolean;
  onClose: () => void;
}

function Selects({ workspace }: Pick<RailProps, 'workspace'>) {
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

/** The rows of the tree: the design's screens, then those only the implementation has. */
function useRows(props: RailProps, standings: ReturnType<typeof standingsOf>) {
  const { workspace, screen, current, changed, onPick, onClose } = props;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const sides = useSides();
  const go = (id: string, change: Record<string, string>) => {
    onClose();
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
    return {
      key: s.id,
      title: stateName(s.id),
      current: s.id === current,
      mark: status,
      count: open,
      note: failed ? 'fails' : changed?.has(s.id) ? 'changed' : undefined,
      onPick: () => {
        if (at.id !== screen || !onPick) return go(at.id, { state: s.id });
        onClose();
        onPick(s);
      },
    };
  };
  const own = workspace.design.screens.map((at): TreeScreen => {
    const whole = standings.screen(at.id);
    return {
      id: at.id,
      title: at.title,
      open: at.id === screen,
      mark: whole.status,
      count: whole.open,
      needs: needsYou(whole),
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

function GoneLine(props: { count: number; open: boolean; onOpen: () => void }) {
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
  const { workspace, open, onClose, goneOpen = false, onGone } = props;
  const review = useDesignReview(workspace.project, workspace.direction?.id).data;
  const standings = standingsOf(workspace.design, review);
  const rows = useRows(props, standings);
  const sheet = useSheet(open, onClose);
  const gone = standings.gone.length;
  return (
    <ScreenTree
      sheetRef={sheet}
      screens={rows}
      selects={<Selects {...props} />}
      needs={countWaiting(rows) + gone}
      open={open}
      onClose={onClose}
      foot={
        gone > 0 &&
        onGone && (
          <GoneLine
            count={gone}
            open={goneOpen}
            onOpen={() => {
              onClose();
              onGone();
            }}
          />
        )
      }
    />
  );
}
