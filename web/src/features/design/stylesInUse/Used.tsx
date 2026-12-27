/* Where one value is used: by screen, then state, each with how many elements, and Review there. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cutTip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { counted } from '../../checks/problems.js';
import { stateName } from '../model.js';
import { carried, screenPath } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import type { InState, Value } from './inUse.js';
import { nameOf, sumOf } from './words.js';

/** States shown of a screen before "Show all". */
const FEW = 4;

function States({ workspace, params, states }: { workspace: ReadyWorkspace; params: URLSearchParams } & Listed) {
  const [all, setAll] = useState(false);
  return (
    <ul>
      {(all ? states : states.slice(0, FEW)).map(({ job, count }) => {
        const { screen, state, profile, skin, viewport } = job;
        const to = carried(params, { state: state.id, profile, skin, vp: viewport.id });
        return (
          <li key={job.key}>
            <Link className="su-line su-state" to={screenPath(workspace.project, screen.id) + to}>
              <span className="su-name-line" {...cutTip(stateName(state.id))}>
                {stateName(state.id)}
              </span>
              <span className="ck-count">{count}</span>
            </Link>
          </li>
        );
      })}
      {states.length > FEW && !all && (
        <li>
          <button type="button" className="btn plain su-all" onClick={() => setAll(true)}>
            Show all {states.length}
          </button>
        </li>
      )}
    </ul>
  );
}

interface Listed {
  states: InState[];
}

function Screen(props: { workspace: ReadyWorkspace; params: URLSearchParams; first: boolean } & Listed) {
  const { states, first, ...at } = props;
  const [open, setOpen] = useState(first);
  return (
    <li>
      <button type="button" className="su-line su-screen" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="st-chev">
          <Icon name="next" />
        </span>
        <span className="su-name-line" {...cutTip(states[0]?.job.screen.title ?? '')}>
          {states[0]?.job.screen.title}
        </span>
        <span className="ck-count">{counted(states.length, 'state')}</span>
      </button>
      {open && <States {...at} states={states} />}
    </li>
  );
}

export function Used(props: { workspace: ReadyWorkspace; params: URLSearchParams; value: Value; onClose: () => void }) {
  const { workspace, params, value, onClose } = props;
  const screens = new Map<string, InState[]>();
  for (const state of value.states) {
    const of = screens.get(state.job.screen.id);
    if (of) of.push(state);
    else screens.set(state.job.screen.id, [state]);
  }
  const colour = value.value.startsWith('#') ? value.value : undefined;
  return (
    <section className="ck-detail" aria-label="Where it is used">
      <div className="ck-pane">
        <div className="su-usedhead">
          {colour && <span className="su-chip" style={{ background: colour }} aria-hidden="true" />}
          <h2>{nameOf(value)}</h2>
          <button type="button" className="icon-btn panel-x" aria-label="Close the panel" onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <p className="ck-at">{sumOf(value)}</p>
        <ul className="su-uses">
          {[...screens.values()].map((states, i) => (
            <Screen
              key={`${value.key} ${states[0]?.job.screen.id}`}
              workspace={workspace}
              params={params}
              states={states}
              first={i === 0}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
