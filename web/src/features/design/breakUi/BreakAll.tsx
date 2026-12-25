/* Checks' Break UI: one button breaks every screen, a few at a time. A line for each screen says how
   far it is or how many findings of each level it has; a line with findings opens under itself.
   With many screens, the ones with nothing to say are folded. */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Design, ScreenDef } from '../model.js';
import { useDesignReview } from '../reviewData.js';
import { carried, screenPath } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { isGoing, worstFirst, type Finding, type ScreenResult } from '../breaking/findings.js';
import { pageOf, startBreak, stopBreak, useBreakResults } from '../breaking/store.js';
import { findingLink } from './link.js';
import { FOLD_OVER, rowsToShow, sectionOf, type Row } from './rows.js';
import { unsorted, type Sorting } from './sorting.js';
import { countsOf, LEVEL_NAMES, LEVEL_TONE, placesShort, runningLine } from './words.js';

const NONE: never[] = [];

/** Every screen with content to try, with what is known of it. */
function useRows({ project, design }: ReadyWorkspace): Row[] {
  const results = useBreakResults(design);
  const { data } = useDesignReview(project);
  const sorting: Sorting = { entries: data?.sorted ?? NONE, comments: data?.comments ?? NONE };
  return useMemo(
    () => design.screens.map((screen) => ({ screen, result: results.get(screen.id) as ScreenResult })),
    [design, results],
  )
    .filter((r) => r.result.fields > 0)
    .map((r) => ({ ...r, left: unsorted(worstFirst(r.result.findings), r.screen.id, sorting) }));
}

function FindingCard({
  workspace,
  screen,
  finding,
}: {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  finding: Finding;
}) {
  const [params] = useSearchParams();
  const { design, project } = workspace;
  const to = () => {
    const change = findingLink(design, finding, pageOf(design, screen, finding), params);
    return screenPath(project, screen.id) + carried(params, change);
  };
  const said = finding.message.charAt(0).toLowerCase() + finding.message.slice(1);
  return (
    <li className="bk-card">
      <span className="bk-cardname">
        <span className={`bk-dot ${LEVEL_TONE[finding.level]}`} aria-hidden="true" />
        <b>{finding.name}</b>
      </span>
      <span>
        {LEVEL_NAMES[finding.level]}: {said} · {placesShort(design, finding)}
      </span>
      <Link className="btn plain" to={to()}>
        Open in Review<span className="sr-only">: {finding.name}</span>
      </Link>
    </li>
  );
}

function Counts({ left }: { left: Finding[] }) {
  return countsOf(left).map(({ level, n }) => (
    <span key={level} className="bk-count">
      <span className={`bk-dot ${LEVEL_TONE[level]}`} aria-hidden="true" />
      {n} {LEVEL_NAMES[level].toLowerCase()}
    </span>
  ));
}

/** What a line says of a screen that is not being looked at. */
function saidOf({ result }: Row): { tone: string; text: string } {
  const { state, fields, done, reason } = result;
  if (state === 'none') return { tone: '', text: `${fields} ${fields === 1 ? 'field' : 'fields'}, not tried yet` };
  if (state === 'waiting') return { tone: 'is-idle', text: 'waiting' };
  if (state === 'failed') return { tone: 'is-error', text: `Not tried. ${reason ?? ''}` };
  if (state === 'stopped') return { tone: 'is-idle', text: `stopped after ${done} of ${fields} fields` };
  return { tone: 'is-ok', text: 'nothing broke' };
}

function Said({ row, open, onOpen }: { row: Row; open: boolean; onOpen: () => void }) {
  const { screen, result, left } = row;
  if (result.state === 'running')
    return (
      <span className="bk-said is-running">
        {runningLine(result)}
        <progress
          className="bk-bar"
          aria-label={`${screen.title}: fields done`}
          max={Math.max(1, result.fields)}
          value={result.done}
        />
      </span>
    );
  if (left.length > 0)
    return (
      <button type="button" className="bk-said" aria-expanded={open} onClick={onOpen}>
        <Counts left={left} />
        {result.state === 'stopped' && ' · stopped'}
        <span className="bk-chevron" aria-hidden="true" />
      </button>
    );
  const { tone, text } = saidOf(row);
  return (
    <span className={result.state === 'none' ? 'bk-said is-untried' : 'bk-said'}>
      {tone && <span className={`bk-dot ${tone}`} aria-hidden="true" />}
      <span className="bk-why">{text}</span>
    </span>
  );
}

function ScreenRow({ workspace, row }: { workspace: ReadyWorkspace; row: Row }) {
  const [open, setOpen] = useState(false);
  const { screen, result, left } = row;
  const { design } = workspace;
  return (
    <li className="bk-screen">
      <div className="bk-screenhead">
        <h3>{screen.title}</h3>
        <Said row={row} open={open} onOpen={() => setOpen(!open)} />
        {!isGoing(result) && (
          <button type="button" className="btn plain" onClick={() => startBreak(design, screen)}>
            Break it<span className="sr-only">: {screen.title}</span>
          </button>
        )}
      </div>
      {open && left.length > 0 && (
        <ul>
          {left.map((f) => (
            <FindingCard key={f.key} workspace={workspace} screen={screen} finding={f} />
          ))}
        </ul>
      )}
      {open && result.unseen.length > 0 && (
        <p className="bk-say">Not tried, because the screen does not show them: {result.unseen.join(', ')}.</p>
      )}
      {open && result.unknown.length > 0 && (
        <p className="bk-say">Not understood in the schema, so not respected: {result.unknown.join(', ')}.</p>
      )}
    </li>
  );
}

function Head({ design, rows }: { design: Design; rows: Row[] }) {
  const { going, said, heading, line, button } = sectionOf(rows);
  const press = () => {
    if (going) stopBreak(design);
    else startBreak(design, ...rows.map((r) => r.screen));
  };
  return (
    <>
      <div className="bk-title">
        <h2>{heading}</h2>
        {rows.length > 0 && (
          <button type="button" className="btn ghost" onClick={press}>
            {button}
          </button>
        )}
      </div>
      {line && <p className="bk-lead">{line}</p>}
      <p className="sr-only" role="status">
        {said}
      </p>
    </>
  );
}

export function BreakAll({ workspace }: { workspace: ReadyWorkspace }) {
  const rows = useRows(workspace);
  const [all, setAll] = useState(false);
  const { shown, folded, label } = rowsToShow(rows);
  return (
    <section className="bk-all" aria-label="Break UI">
      <Head design={workspace.design} rows={rows} />
      <ul className="bk-screens">
        {[...shown, ...(all ? folded : [])].map((row) => (
          <ScreenRow key={row.screen.id} workspace={workspace} row={row} />
        ))}
      </ul>
      {folded.length > 0 && (
        <button type="button" className="bk-fold is-row" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? `Fold ${folded.length} screens` : label}
          <span className="bk-chevron" aria-hidden="true" />
        </button>
      )}
      {rows.length > FOLD_OVER && <span className="sr-only">{`${rows.length} screens in all`}</span>}
    </section>
  );
}
