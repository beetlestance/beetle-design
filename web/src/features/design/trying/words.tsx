/* How a run and its breaks are said, in Findings and in Review. */
import { plural } from '../findings.js';
import type { Design, ScreenDef } from '../model.js';
import type { TriedMark } from './TriedMarks.js';
import type { Stage } from './breaks.js';
import type { Run } from './engine.js';
import type { Shown } from './link.js';
import { stopTrying, tryContent } from './store.js';

export const isGoing = (run: Run | undefined) => run?.state === 'waiting' || run?.state === 'running';

/** What a run says of a screen; `fields` are those it would try. */
export function runText(run: Run | undefined, fields: number): string {
  if (!run) return `${plural(fields, 'field')}, not tried yet`;
  if (run.state === 'waiting') return 'Waiting for the screen before it';
  if (run.state === 'running') return `Trying ${run.now}`;
  if (run.state === 'failed') return `Not tried. ${run.reason ?? ''}`;
  const n = run.breaks.length;
  const found = n > 0 ? `${plural(n, 'field')} ${n === 1 ? 'breaks' : 'break'} the page` : 'Nothing breaks';
  return run.state === 'stopped' ? `Stopped. ${found} so far` : found;
}

export function Progress({ run }: { run: Run }) {
  return (
    <span className="dz-tryrun">
      <progress className="dz-trybar" aria-label="Values tried" max={Math.max(1, run.total)} value={run.done} />
      {run.done} of {run.total}
    </span>
  );
}

export function TryButton({ design, screen, run }: { design: Design; screen: ScreenDef; run: Run | undefined }) {
  const going = isGoing(run);
  const press = () => (going ? stopTrying(design.versionId, screen.id) : tryContent(design, screen));
  return (
    <button type="button" className="btn ghost" onClick={press}>
      {going ? 'Stop' : run ? 'Try again' : 'Try content'}
      <span className="sr-only">: {screen.title}</span>
    </button>
  );
}

/** Limits a tried value may not respect. */
export function Unknown({ run }: { run: Run | undefined }) {
  if (!run || run.unknown.length === 0) return null;
  return <p className="dz-tryunknown">Not understood in the schema, so not respected: {run.unknown.join(', ')}.</p>;
}

/** "Phone from 7, Desktop from 45". */
export const widthsOf = ({ from }: Stage) =>
  from.map(({ viewport, size }) => (size === undefined ? viewport.label : `${viewport.label} from ${size}`)).join(', ');

const named = (id: string, what: string) => `el:${id} ${what}`;

/** The marks over the page: with the size that fits, only that all is well. */
export function marksOf({ stage, fits }: Shown): TriedMark[] {
  if (!stage) return [];
  const { changed, broken, touches, severity, rule } = stage;
  if (fits) {
    const anchor = changed ?? broken[0];
    return anchor ? [{ anchor, tone: 'ok', label: named(anchor.id, 'fits') }] : [];
  }
  const verb = rule === 'touches-neighbour' ? 'touches' : 'breaks';
  return [
    ...(changed ? [{ anchor: changed, tone: 'changed' as const, label: named(changed.id, 'changed') }] : []),
    ...broken.map((anchor) => ({ anchor, tone: severity, label: named(anchor.id, verb) })),
    ...touches.map((anchor) => ({ anchor, tone: 'warning' as const, label: named(anchor.id, 'touches') })),
  ];
}
