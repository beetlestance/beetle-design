/* The states of the screen under review, and the way back to Matrix. A red dot marks a state that
   does not load for a profile the screen claims. */
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { comboKey, type Coverage } from './useCoverage.js';
import { useSheet } from './useSheet.js';
import { carried, designPath } from './view.js';

export function StatesRail(props: {
  project: string;
  screen: ScreenDef;
  current: string;
  coverage: Coverage;
  onPick: (state: StateDef) => void;
  /** The narrow layout's sheet has a close button. */
  onClose: () => void;
  open: boolean;
}) {
  const { project, screen, current, coverage, onPick, onClose, open } = props;
  const [params] = useSearchParams();
  const sheet = useSheet(open, onClose);
  const fails = (state: StateDef) =>
    screen.profiles.some((p) => coverage.results.get(comboKey(screen.id, state.id, p))?.ok === false);
  return (
    <aside ref={sheet} className={open ? 'dz-rail dz-states is-open' : 'dz-rail dz-states'} aria-label="States">
      <div className="dz-rail-head">
        <Link className="dz-back" to={designPath(project) + carried(params)}>
          <Icon name="prev" />
          Matrix
        </Link>
        <button type="button" className="btn ghost dz-close" onClick={onClose}>
          Close
        </button>
      </div>
      <h2>{screen.title}</h2>
      <ul>
        {screen.states.map((state) => (
          <li key={state.id}>
            <button type="button" className="dz-st" aria-current={state.id === current} onClick={() => onPick(state)}>
              <span className={fails(state) ? 'dz-mark is-fail' : 'dz-mark'} aria-hidden="true" />
              <span className="dz-stname">{stateName(state.id)}</span>
              {fails(state) && <span className="dz-fails">fails</span>}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
