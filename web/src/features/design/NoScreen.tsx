/* A screen the version, or the direction, does not have. */
import { Link } from 'react-router-dom';
import type { InDirection } from './DesignReview.js';
import { DesignTop } from './DesignTop.js';
import { carried, designPath, directionsPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export function NoScreen(props: { workspace: ReadyWorkspace; id: string; top?: InDirection['top'] | undefined }) {
  const { workspace, id, top } = props;
  const [params] = useQueryChange();
  const gone = workspace.direction !== undefined;
  const to = gone
    ? directionsPath(workspace.project) + carried(params, { direction: undefined, screen: id })
    : designPath(workspace.project) + carried(params);
  return (
    <>
      <DesignTop workspace={workspace} view="review" {...top} />
      <main id="design-main" className="rv-main dz-page">
        <div className="dz-note">
          <h1>{gone ? `“${id}” is not in this direction` : `No screen “${id}” in this version`}</h1>
          <Link to={to}>{gone ? 'Open Directions' : 'Open Matrix'}</Link>
        </div>
      </main>
    </>
  );
}
