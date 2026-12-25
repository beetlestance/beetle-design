/* Checks' Try content: one button tries every screen, a few at a time. A line for each screen says
   how far it is or what it broke, worst first once all are done; a line that broke opens under
   itself. With many screens, the ones with nothing to say are folded. */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SEVERITY_TONE } from '../findings.js';
import { stateName, type ScreenDef } from '../model.js';
import { useDesignReview } from '../reviewData.js';
import { carried, screenPath } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { limitText, whenOf, type Break, type Stage } from './breaks.js';
import type { Run } from './engine.js';
import { fieldsOf } from './fields.js';
import { linkTo } from './link.js';
import { leftOf, type Sorting } from './sorting.js';
import { stopAll, tryContent, useRuns } from './store.js';
import { FOLD_OVER, rowsToShow, sectionOf, type Row } from './tryRows.js';
import { isGoing, TryButton, Unknown, widthsOf } from './words.js';

const NONE: never[] = [];

/** Every screen with content to try, with what is known of it. */
function useRows({ project, design }: ReadyWorkspace): Row[] {
  const runs = useRuns(design.versionId);
  const { data } = useDesignReview(project);
  const screens = useMemo(
    () => design.screens.map((screen) => ({ screen, fields: fieldsOf(design, screen).length })),
    [design],
  );
  const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
  return screens
    .filter((s) => s.fields > 0)
    .map((s) => ({ ...s, ...leftOf(runs.get(s.screen.id), s.screen.id, sorting) }));
}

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
        <span className="dz-tryopen">Open in Review</span>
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

const fieldsBreak = (n: number, of: number) => `${n} of ${of} fields ${n === 1 ? 'breaks' : 'break'}`;

const breaking = (n: number) => `${n} ${n === 1 ? 'breaks' : 'break'} so far`;

/** What a line says of a run that has started on its screen. */
function foundBy(run: Run, { breaks, sorted, fields }: Row): string {
  if (run.state === 'running') {
    const soFar = breaks.length > 0 ? ` · ${breaking(breaks.length)}` : '';
    return `trying, ${run.fieldsDone} of ${fields} fields${soFar}`;
  }
  const also = sorted > 0 ? `, ${sorted} sorted` : '';
  const found = breaks.length > 0 ? fieldsBreak(breaks.length, fields) : 'nothing breaks';
  if (run.state === 'done') return `${found}${also}`;
  return `stopped after ${run.fieldsDone} of ${fields} fields · ${found} so far${also}`;
}

/** What a line says of its screen. */
function saidOf(row: Row): string {
  const { run, fields } = row;
  // One stopped before its first value is as good as not tried.
  if (!run || (run.state === 'stopped' && run.done === 0))
    return `${fields} ${fields === 1 ? 'field' : 'fields'}, not tried yet`;
  if (run.state === 'waiting') return 'waiting';
  if (run.state === 'failed') return `Not tried. ${run.reason ?? ''}`;
  return foundBy(run, row);
}

const toneOf = ({ run, breaks }: Row) => {
  if (run?.state === 'failed' || breaks.some((b) => b.stages.some((s) => s.severity === 'error'))) return 'is-error';
  if (breaks.length > 0) return 'is-warning';
  return run?.state === 'done' ? 'is-ok' : 'is-idle';
};

/** Whether there is anything to open under a line: what broke, and once it has ended, what could not
    be tried. */
const hasMore = ({ run, breaks }: Row) =>
  breaks.length > 0 || (!isGoing(run) && (run?.unknown.length ?? 0) + (run?.unseen.length ?? 0) > 0);

function Said({ row, open, onOpen }: { row: Row; open: boolean; onOpen: () => void }) {
  const inside = (
    <>
      {row.run?.state !== 'running' && <span className={`dz-sev ${toneOf(row)}`} aria-hidden="true" />}
      {saidOf(row)}
    </>
  );
  if (!hasMore(row)) return <span className="dz-trysaid">{inside}</span>;
  return (
    <button type="button" className="dz-trysaid" aria-expanded={open} onClick={onOpen}>
      {inside}
      <span className="dz-trychevron" aria-hidden="true" />
    </button>
  );
}

function ScreenRow({ workspace, row }: { workspace: ReadyWorkspace; row: Row }) {
  const [open, setOpen] = useState(false);
  const { screen, run, breaks } = row;
  return (
    <li className="dz-tryscreen">
      <div className="dz-tryhead">
        <h3>{screen.title}</h3>
        <div>
          <Said row={row} open={open} onOpen={() => setOpen(!open)} />
          {run?.state === 'running' && (
            <progress
              className="dz-trybar"
              aria-label={`${screen.title}: values tried`}
              max={Math.max(1, run.total)}
              value={run.done}
            />
          )}
        </div>
        {!isGoing(run) && <TryButton design={workspace.design} screen={screen} run={run} quiet />}
      </div>
      {open && hasMore(row) && (
        <>
          <ul>
            {breaks.map((found) => (
              <FieldRow key={found.field.name} workspace={workspace} screen={screen} found={found} />
            ))}
          </ul>
          <Unknown run={run} />
        </>
      )}
    </li>
  );
}

function Head({ workspace, rows }: { workspace: ReadyWorkspace; rows: Row[] }) {
  const { design } = workspace;
  const { going, said, heading, line, button } = sectionOf(rows);
  const press = () => {
    if (going) stopAll(design.versionId);
    else tryContent(design, ...design.screens.filter((screen) => rows.some((r) => r.screen.id === screen.id)));
  };
  return (
    <>
      <div className="dz-trytitle">
        <h2>{heading}</h2>
        {rows.length > 0 && (
          <button type="button" className="btn ghost" onClick={press}>
            {button}
          </button>
        )}
      </div>
      <p className="dz-trylead">{line}</p>
      <p className="sr-only" role="status">
        {said}
      </p>
    </>
  );
}

export function TryContent({ workspace }: { workspace: ReadyWorkspace }) {
  const rows = useRows(workspace);
  const [all, setAll] = useState(false);
  const { shown, folded, label } = rowsToShow(rows);
  return (
    <section className="dz-tryall" aria-label="Try content">
      <Head workspace={workspace} rows={rows} />
      <ul className="dz-tryscreens">
        {[...shown, ...(all ? folded : [])].map((row) => (
          <ScreenRow key={row.screen.id} workspace={workspace} row={row} />
        ))}
      </ul>
      {folded.length > 0 && (
        <button type="button" className="dz-tryfold" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? `Fold ${folded.length} screens` : label}
          <span className="dz-trychevron" aria-hidden="true" />
        </button>
      )}
      {rows.length > FOLD_OVER && <span className="sr-only">{`${rows.length} screens in all`}</span>}
    </section>
  );
}
