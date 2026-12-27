/* Changed since in the filter panel and the change counts across the top of the grid
   (comparison plan, step 2; the prototype's Revisions block). */
import { tip } from '../../../components/HoverLabel.js';
import { CHANGES, KIND_WORD, type ChangeCounts } from '../compare/matching.js';
import type { MatrixCompare } from './useMatrixCompare.js';

/** The link names no revision of this project, or the comparison failed: why, and a way on. */
function Trouble({ cmp }: { cmp: MatrixCompare }) {
  const prev = cmp.previous && cmp.previous.id !== cmp.before ? cmp.previous : undefined;
  const failed = cmp.state === 'failed';
  const said = failed
    ? `The comparison could not be loaded: ${(cmp.query.error as Error | null)?.message ?? ''}`
    : `The link names ${cmp.label ?? ''}, which is not a revision of this project.`;
  return (
    <>
      <p className="cmp-hint is-bad" role="alert">
        {said}
      </p>
      {failed && (
        <button type="button" className="chip" onClick={() => void cmp.query.refetch()}>
          Retry
        </button>
      )}
      {!failed && prev && (
        <button type="button" className="chip" onClick={() => cmp.compareWith(prev.id)}>
          Compare with {prev.label}
        </button>
      )}
    </>
  );
}

/** How many of this revision's shots differ from Before. */
function Ready({ cmp, shots }: { cmp: MatrixCompare; shots: number }) {
  if (!cmp.index || !cmp.label) return null;
  return (
    <p className="cmp-hint">
      {(shots - cmp.index.counts.unchanged).toLocaleString()} of {shots.toLocaleString()} shots changed since{' '}
      {cmp.label}.
    </p>
  );
}

function Hint({ cmp, shots }: { cmp: MatrixCompare; shots: number }) {
  if (cmp.state === 'loading' || (cmp.state === 'off' && !cmp.index))
    return (
      <p className="cmp-hint" role="status">
        Comparing with {cmp.label}
      </p>
    );
  if (cmp.state === 'ready' || cmp.state === 'off') return <Ready cmp={cmp} shots={shots} />;
  return <Trouble cmp={cmp} />;
}

function Legend({ counts }: { counts: ChangeCounts }) {
  const rows: [keyof ChangeCounts, string][] = [
    ['changed', 'ringed'],
    ['added', 'ringed'],
    ['ambiguous', 'ringed'],
    ['removed', 'outlined, at the end'],
    ['unchanged', 'dimmed'],
  ];
  return (
    <ul className="cmp-legend">
      {rows.map(([kind, how]) => (
        <li key={kind}>
          <span className={`cmp-dot k-${kind}`} aria-hidden="true" />
          {KIND_WORD[kind]} <b>{counts[kind].toLocaleString()}</b> <span className="dim">{how}</span>
        </li>
      ))}
    </ul>
  );
}

/** Off with one revision, a Before that is not here, or nothing to pick. */
function chipOff(cmp: MatrixCompare): boolean {
  return cmp.state === 'not-here' || (cmp.state === 'off' && !cmp.previous);
}

/** The filter's chip, with how many cases it keeps while it is on. */
function ChangedChip({ cmp }: { cmp: MatrixCompare }) {
  const off = chipOff(cmp);
  const n = cmp.on && !off ? cmp.index?.changes : undefined;
  return (
    <button
      type="button"
      className="chip"
      aria-pressed={cmp.on && !off}
      disabled={off}
      {...tip('Changed since: only the cases with a change since the revision picked in the path')}
      onClick={cmp.on ? cmp.turnOff : cmp.turnOn}
    >
      {`Changed since ${cmp.label ?? '…'}`}
      {n !== undefined && <span className="mx-chip-count"> {n.toLocaleString()}</span>}
    </button>
  );
}

/** The Revisions group: Changed since, a filter like Problems only. With one revision there is
    nothing to compare, and with nothing changed there is nothing to filter or count: no group. */
export function ChangedSince({ cmp, shots }: { cmp: MatrixCompare; shots: number }) {
  if (cmp.state === 'only' || (cmp.on && cmp.index?.changes === 0)) return null;
  return (
    <fieldset className="mx-pgroup">
      <legend>Revisions</legend>
      <div className="chips">
        <ChangedChip cmp={cmp} />
      </div>
      <Hint cmp={cmp} shots={shots} />
      {cmp.on && cmp.index && <Legend counts={cmp.index.counts} />}
    </fieldset>
  );
}

/** Changed, added, removed and ambiguous, leading the counts row while Changed since is on. */
export function ChangeCountsRow({ counts }: { counts: ChangeCounts }) {
  return (
    <>
      {CHANGES.map((kind, i) => (
        <span key={kind} className={`mx-count cmp-count${i === CHANGES.length - 1 ? ' is-last-change' : ''}`}>
          <span className={`cmp-dot k-${kind}`} aria-hidden="true" />
          {counts[kind].toLocaleString()} {kind}
        </span>
      ))}
    </>
  );
}
