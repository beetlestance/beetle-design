/* A screen the version does not have: said in the stage's place, beside the list of those it has. */
import { useNavigate } from 'react-router-dom';
import { Message } from '../../components/Message.js';
import { stepsThrough } from '../../components/screenRows.js';
import { IdleDock } from '../review/Dock.js';
import { useViewPrefs } from '../review/useViewPrefs.js';
import { DesignRailOf, useDesignList } from './DesignRail.js';
import { DesignTop } from './DesignTop.js';
import { carried, designPath, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export function NoScreen({ workspace, id }: { workspace: ReadyWorkspace; id: string }) {
  const [params] = useQueryChange();
  const navigate = useNavigate();
  const [prefs] = useViewPrefs();
  const list = useDesignList({ workspace, screen: '', current: '' });
  // Nothing is on view, so the arrows lead to the first and the last state.
  const steps = { ...stepsThrough(list.screens, 'all', true), bare: true };
  return (
    <>
      <DesignTop workspace={workspace} view="review" />
      <main id="design-main" className={`rv-main dz-stage surround-${prefs.surround}`}>
        <div className="stage-note">
          <Message
            art="notfound"
            level={1}
            title={`No screen “${id}” in this version`}
            actions={
              <button
                type="button"
                className="btn"
                onClick={() => void navigate(designPath(workspace.project) + carried(params))}
              >
                Open Matrix
              </button>
            }
          />
        </div>
      </main>
      <IdleDock prefs={prefs} />
      <DesignRailOf workspace={workspace} list={{ ...list, steps }} />
    </>
  );
}

/** Review of a design with no screen, component or token to put on the stage. */
export function NoScreens({ workspace }: { workspace: ReadyWorkspace }) {
  const [prefs] = useViewPrefs();
  const list = useDesignList({ workspace, screen: '', current: '' });
  return (
    <>
      <DesignTop workspace={workspace} view="review" />
      <main id="design-main" className={`rv-main dz-stage surround-${prefs.surround}`}>
        <div className="stage-note">
          <Message art="empty" level={1} title="No screens yet" />
        </div>
      </main>
      <IdleDock prefs={prefs} />
      <DesignRailOf workspace={workspace} list={list} />
    </>
  );
}

/** The Matrix of a design with no screen: there are no states to lay out, and the way to what it has. */
export function NoMatrix({ workspace }: { workspace: ReadyWorkspace }) {
  const [params] = useQueryChange();
  const navigate = useNavigate();
  const [prefs] = useViewPrefs();
  return (
    <>
      <DesignTop workspace={workspace} view="matrix" />
      <main id="design-main" className={`rv-main dz-stage is-norail surround-${prefs.surround}`}>
        <div className="stage-note">
          <Message
            art="empty"
            level={1}
            title="No screens yet"
            actions={
              <button
                type="button"
                className="btn"
                onClick={() => void navigate(screenPath(workspace.project, undefined) + carried(params))}
              >
                Open Review
              </button>
            }
          >
            <p>The components and styles are in Review.</p>
          </Message>
        </div>
      </main>
    </>
  );
}
