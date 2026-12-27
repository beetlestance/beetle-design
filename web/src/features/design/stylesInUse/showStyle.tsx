import { screenPreview } from '../preview.js';
/* A warning of Styles in use looked at: two near colours touching, or a state that has the style,
   with one element marked. */
import type { Shown } from '../../checks/Detail.js';
import { SavedPicture } from '../LivePicture.js';
import { stateName } from '../model.js';
import { carried, checksPath, screenPath } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import type { InState } from './inUse.js';
import { NotToken } from './Pick.js';
import type { StyleProblem } from './problems.js';
import { nameOf, uses } from './words.js';

interface At {
  workspace: ReadyWorkspace;
  params: URLSearchParams;
}

function showTwins({ workspace, params }: At, problem: StyleProblem & { what: 'twins' }): Shown {
  const { pair, theme, heading, sum } = problem;
  return {
    title: heading,
    at: sum,
    picture: (
      <div className="su-twins">
        {pair.map((v) => (
          <div key={v.key}>
            <span style={{ background: v.value }} />
            <p>
              <NotToken token={v.token} />
              <b>{nameOf(v)}</b>
              {uses(v.count)}
            </p>
          </div>
        ))}
      </div>
    ),
    to: checksPath(workspace.project) + carried(params, { page: 'styles', value: pair[0].key, skin: theme }),
    go: 'Show in Styles in use',
  };
}

function showState({ workspace, params }: At, states: InState[], place: string): Shown {
  const { job, anchor } = states.find((s) => s.job.key === place) ?? (states[0] as InState);
  const { screen, state, profile, skin, viewport } = job;
  const title = `${screen.title} · ${stateName(state.id)}`;
  return {
    at: title,
    picture: (
      <SavedPicture
        key={job.key}
        preview={screenPreview(workspace.design, job)}
        viewport={viewport}
        anchor={anchor}
        title={`${title}, with the element marked`}
      />
    ),
    to: screenPath(workspace.project, screen.id) + carried(params, { state: state.id, profile, skin, vp: viewport.id }),
  };
}

export const showStyle = (at: At, problem: StyleProblem, place: string): Shown =>
  problem.what === 'twins' ? showTwins(at, problem) : showState(at, problem.states, place);
