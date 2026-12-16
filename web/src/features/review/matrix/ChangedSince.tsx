/* Changed since in the filter panel and the change counts across the top of the grid
   (comparison plan, step 2; the prototype's Revisions block). */
import { tip } from '../../../components/HoverLabel.js';
import { CHANGES, KIND_WORD, type ChangeCounts } from '../compare/matching.js';
import type { MatrixCompare } from './useMatrixCompare.js';

const HINTS: Partial<Record<MatrixCompare['state'], string>> = {
  only: 'This project has one revision: push another bundle to compare.',
  off: 'Picks the previous revision; change it in the path.',
  ready: 'Pick another revision in the path.',
};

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

function Hint({ cmp }: { cmp: MatrixCompare }) {
  const plain = HINTS[cmp.state];
  if (plain) return <p className="cmp-hint">{plain}</p>;
  if (cmp.state === 'loading')
    return (
      <p className="cmp-hint" role="status">
        Comparing with {cmp.label}
      </p>
    );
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

/** The Revisions group: Changed since, a filter like Problems only. */
/** Off with one revision, a Before that is not here, or nothing to pick. */
function chipOff(cmp: MatrixCompare): boolean {
  return cmp.state === 'only' || cmp.state === 'not-here' || (cmp.state === 'off' && !cmp.previous);
}

export function ChangedSince({ cmp }: { cmp: MatrixCompare }) {
  const off = chipOff(cmp);
  const name = cmp.state === 'only' ? 'Changed since: only one revision' : `Changed since ${cmp.label ?? '…'}`;
  const n = off ? undefined : cmp.index?.changes;
  return (
    <fieldset className="mx-pgroup">
      <legend>Revisions</legend>
      <div className="chips">
        <button
          type="button"
          className="chip"
          aria-pressed={cmp.on && !off}
          disabled={off}
          {...tip('Changed since: only the cases with a change since the revision picked in the path')}
          onClick={cmp.on ? cmp.turnOff : cmp.turnOn}
        >
          {name}
          {n !== undefined && <span className="mx-chip-count"> {n.toLocaleString()}</span>}
        </button>
      </div>
      <Hint cmp={cmp} />
      {cmp.on && cmp.index && <Legend counts={cmp.index.counts} />}
    </fieldset>
  );
}

/** Changed, added, removed and ambiguous, leading the counts row while Changed since is on. */
export function ChangeCountsRow({ counts }: { counts: ChangeCounts }) {
  return (
    <>
      {CHANGES.map((kind) => (
        <span key={kind} className="mx-count cmp-count">
          <span className={`cmp-dot k-${kind}`} aria-hidden="true" />
          <b>{counts[kind].toLocaleString()}</b> {kind}
        </span>
      ))}
      <span className="vsep" aria-hidden="true" />
    </>
  );
}
