/* Findings' Content group: each screen is tried when someone asks, and what breaks is listed by
   field, what goes wrong first above. A line opens Review with that value on the page. */
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SEVERITY_TONE } from '../findings.js';
import { stateName, type ScreenDef } from '../model.js';
import { carried, screenPath } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { limitText, whenOf, type Break, type Stage } from './breaks.js';
import { fieldsOf } from './fields.js';
import { linkTo } from './link.js';
import { useLeft } from './sorting.js';
import { isGoing, Progress, runText, TryButton, Unknown, widthsOf } from './words.js';

function StageLine({ workspace, screen, stage }: { workspace: ReadyWorkspace; screen: ScreenDef; stage: Stage }) {
  const [params] = useSearchParams();
  const to = screenPath(workspace.project, screen.id) + carried(params, linkTo(screen, stage));
  return (
    <li>
      <Link className="dz-trystage" to={to}>
        <span className="dz-fmsg">
          <b>{whenOf(stage)}</b> {stage.message}
        </span>
        <span className="dz-fwhere">{widthsOf(stage)}</span>
        <span className={`dz-badge ${SEVERITY_TONE[stage.severity]}`}>{stage.severity}</span>
      </Link>
    </li>
  );
}

function FieldRow({ workspace, screen, found }: { workspace: ReadyWorkspace; screen: ScreenDef; found: Break }) {
  const { field, stages } = found;
  return (
    <li className="dz-tryfield">
      <div className="dz-fmain">
        {field.name}
        {field.state.open !== null && <span> {stateName(field.state.id)}</span>}
        <small>{limitText(field)}</small>
      </div>
      <ul>
        {stages.map((stage) => (
          <StageLine key={stage.key} workspace={workspace} screen={screen} stage={stage} />
        ))}
      </ul>
    </li>
  );
}

function ScreenRow({ workspace, screen }: { workspace: ReadyWorkspace; screen: ScreenDef }) {
  const { design } = workspace;
  const left = useLeft(workspace.project, design, screen);
  const { run, breaks } = left;
  const fields = useMemo(() => fieldsOf(design, screen).length, [design, screen]);
  return (
    <li className="dz-tryscreen">
      <div className="dz-tryhead">
        <h3>{screen.title}</h3>
        <span className="dz-fmsg">{runText(left, fields)}</span>
        <span className="sr-only" role="status">
          {run && `${screen.title}: ${isGoing(run) ? 'trying content' : runText(left, fields)}`}
        </span>
        {run && isGoing(run) ? (
          <Progress run={run} />
        ) : (
          run && <span className="dz-fwhere">{`${run.done} of ${run.total} values in ${run.fields} fields`}</span>
        )}
        {fields > 0 && <TryButton design={design} screen={screen} run={run} />}
      </div>
      {breaks.length > 0 && (
        <ul>
          {breaks.map((found) => (
            <FieldRow key={found.field.name} workspace={workspace} screen={screen} found={found} />
          ))}
        </ul>
      )}
      <Unknown run={run} />
    </li>
  );
}

export function ContentFindings({ workspace }: { workspace: ReadyWorkspace }) {
  return (
    <section aria-label="Content">
      <h2>Content</h2>
      <p className="dz-trylead">
        Gives one field at a time what its schema allows: nothing, one letter, the longest text, other scripts, no rows,
        many rows. Finds the smallest value that breaks the page. Runs in this browser, when you start it.
      </p>
      <ul className="dz-tryscreens">
        {workspace.design.screens.map((screen) => (
          <ScreenRow key={screen.id} workspace={workspace} screen={screen} />
        ))}
      </ul>
    </section>
  );
}
