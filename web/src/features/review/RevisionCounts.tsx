import type { RevisionResponse } from '@beetle-design/contracts';

type Summary = RevisionResponse['revision']['summary'];

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** The revision's counts. Not scanned is not clean: unscanned shots are always counted. */
export function RevisionCounts({ summary: s }: { summary: Summary }) {
  return (
    <p className="rv-counts">
      <span>{count(s.cases, 'case')}</span>
      <span>{count(s.shots, 'shot')}</span>
      {s.missingShots > 0 && <span className="is-warn">{count(s.missingShots, 'expected shot')} missing</span>}
      <span>
        {s.scannedShots.toLocaleString()} scanned, {(s.shots - s.scannedShots).toLocaleString()} not scanned
      </span>
      <span>{count(s.findings, 'finding')}</span>
    </p>
  );
}
