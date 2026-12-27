/* A screen the version does not have: said in the stage's place, beside the list of those it has. */
import { useNavigate } from 'react-router-dom';
import { Message } from '../../components/Message.js';
import { IdleDock } from '../review/Dock.js';
import { useViewPrefs } from '../review/useViewPrefs.js';
import { DesignRail } from './DesignRail.js';
import { DesignTop } from './DesignTop.js';
import { carried, designPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export function NoScreen({ workspace, id }: { workspace: ReadyWorkspace; id: string }) {
  const [params] = useQueryChange();
  const navigate = useNavigate();
  const [prefs] = useViewPrefs();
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
      <DesignRail workspace={workspace} screen="" current="" />
    </>
  );
}
