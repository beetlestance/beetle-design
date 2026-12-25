/* The states of the screen under review, and the way back to Matrix. A red dot marks a state that
   does not load for a profile the screen claims. In a project with screenshots too, the cases of
   the screen that the design does not have follow. */
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { useSides } from '../sides/context.js';
import { RailScreens } from '../sides/RailScreens.js';
import { StateRow } from '../sides/StateRow.js';
import { stateName, titleOf, type ScreenDef, type StateDef } from './model.js';
import { comboKey, type Coverage } from './useCoverage.js';
import { useSheet } from './useSheet.js';
import { carried, designPath, screenPath } from './view.js';

/** The cases of a screen that the design does not have. */
function useExtra(screen: string) {
  const group = useSides().pairing?.groups.find((g) => g.id === screen);
  return group?.units.filter((u) => u.ref === undefined) ?? [];
}

/** The way back to Matrix or, in a direction, to Directions at the same screen and state. */
function Back(props: { project: string; screen: string; state: string; directions: string | undefined }) {
  const { project, screen, state, directions } = props;
  const [params] = useSearchParams();
  const to =
    directions === undefined
      ? designPath(project) + carried(params)
      : directions + carried(params, { direction: undefined, screen, state });
  return (
    <Link className="dz-back" to={to}>
      <Icon name="prev" />
      {directions === undefined ? 'Matrix' : 'Directions'}
    </Link>
  );
}

interface GoneLine {
  count: number;
  open: boolean;
  onOpen: () => void;
}

/** Comments on screens this version no longer has. */
function Gone({ gone, onClose }: { gone: GoneLine; onClose: () => void }) {
  return (
    <button
      type="button"
      className="dz-gone"
      aria-expanded={gone.open}
      onClick={() => {
        onClose();
        gone.onOpen();
      }}
    >
      <span className="cm-dot" aria-hidden="true" />
      {gone.count === 1 ? '1 comment on a screen that is gone' : `${gone.count} comments on screens that are gone`}
    </button>
  );
}

export function StatesRail(props: {
  project: string;
  title: string;
  /** The screen's id, when the design has no such screen. */
  group?: string | undefined;
  screen: ScreenDef | undefined;
  /** The state on view, or a case the design does not have. */
  current: string;
  coverage: Coverage;
  /** The states a direction added or changed. */
  changed?: Set<string> | undefined;
  gone?: GoneLine | undefined;
  /** In a direction: the way back to Directions, in place of Matrix. */
  directions?: string | undefined;
  /** Without it a state opens by its link. */
  onPick?: (state: StateDef) => void;
  /** The narrow layout's sheet has a close button. */
  onClose: () => void;
  open: boolean;
}) {
  const { project, title, group, screen, current, coverage, onPick, onClose, open, changed, directions, gone } = props;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const sheet = useSheet(open, onClose);
  const id = screen?.id ?? group ?? '';
  const extra = useExtra(id);
  const go = (change: Record<string, string>) => void navigate(screenPath(project, id) + carried(params, change));
  const fails = (at: ScreenDef, state: StateDef) =>
    at.profiles.some((p) => coverage.results.get(comboKey(at.id, state.id, p))?.ok === false);
  return (
    <aside ref={sheet} className={open ? 'dz-rail dz-states is-open' : 'dz-rail dz-states'} aria-label="States">
      <div className="dz-rail-head">
        <Back project={project} screen={id} state={current} directions={directions} />
        <button type="button" className="btn ghost dz-close" onClick={onClose}>
          Close
        </button>
      </div>
      <h2>{title || titleOf(id)}</h2>
      <ul>
        {screen?.states.map((state) => (
          <StateRow
            key={state.id}
            title={stateName(state.id)}
            current={state.id === current}
            mark={fails(screen, state) ? 'dz-mark is-fail' : 'dz-mark'}
            note={fails(screen, state) ? 'fails' : changed?.has(state.id) ? 'changed' : undefined}
            onPick={() => (onPick ? onPick(state) : go({ state: state.id }))}
          />
        ))}
        {extra.map((unit) => (
          <StateRow
            key={unit.key}
            title={unit.title}
            current={unit.key === current}
            mark="dz-mark is-none"
            note="not in the design"
            onPick={() => go({ case: unit.key })}
          />
        ))}
      </ul>
      {gone !== undefined && gone.count > 0 && <Gone gone={gone} onClose={onClose} />}
      <RailScreens
        current={id}
        onPick={(to) => {
          onClose();
          const [first] = to.units;
          const change = !to.designed && first ? { case: first.key } : {};
          void navigate(screenPath(project, to.id) + carried(params, change));
        }}
      />
    </aside>
  );
}
