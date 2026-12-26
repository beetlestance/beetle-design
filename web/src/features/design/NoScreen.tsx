/* A screen the version does not have. */
import { Link } from 'react-router-dom';
import { DesignTop } from './DesignTop.js';
import { carried, designPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export function NoScreen({ workspace, id }: { workspace: ReadyWorkspace; id: string }) {
  const [params] = useQueryChange();
  return (
    <>
      <DesignTop workspace={workspace} view="review" />
      <main id="design-main" className="rv-main dz-page">
        <div className="dz-note">
          <h1>{`No screen “${id}” in this version`}</h1>
          <Link to={designPath(workspace.project) + carried(params)}>Open Matrix</Link>
        </div>
      </main>
    </>
  );
}
