/* How a run and its breaks are said, in Findings and in Review. */
import { plural } from '../findings.js';
import type { Design, ScreenDef } from '../model.js';
import type { TriedMark } from './TriedMarks.js';
import type { Break, Stage } from './breaks.js';
import type { Run } from './engine.js';
import type { Shown } from './link.js';
import { stopTrying, tryContent } from './store.js';
import type { Value } from './values.js';

export const isGoing = (run: Run | undefined) => run?.state === 'waiting' || run?.state === 'running';

/** What a run found and is left to sort. */
function leftText(fields: number, sorted: number): string {
  const also = sorted > 0 ? `, ${sorted} sorted` : '';
  if (fields === 0) return `Nothing ${sorted > 0 ? 'else ' : ''}breaks${also}`;
  return `${plural(fields, 'field')} ${fields === 1 ? 'breaks' : 'break'} the page${also}`;
}

export interface Left {
  run: Run | undefined;
  breaks: Break[];
  /** How many breaks a person answered for. */
  sorted: number;
}

/** What a run says of a screen; `fields` are those it would try. */
export function runText({ run, breaks, sorted }: Left, fields: number): string {
  if (!run) return `${plural(fields, 'field')}, not tried yet`;
  if (run.state === 'waiting') return 'Waiting for the screens before it';
  if (run.state === 'running') return `Trying ${run.now}`;
  if (run.state === 'failed') return `Not tried. ${run.reason ?? ''}`;
  const found = leftText(breaks.length, sorted);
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

/** `quiet` is a line's own button under one that tries every screen. */
export function TryButton(props: { design: Design; screen: ScreenDef; run: Run | undefined; quiet?: boolean }) {
  const { design, screen, run, quiet = false } = props;
  const going = isGoing(run);
  const press = () => (going ? stopTrying(design.versionId, screen.id) : tryContent(design, screen));
  return (
    <button type="button" className={quiet ? 'btn ghost dz-tryquiet' : 'btn ghost'} onClick={press}>
      {going ? 'Stop' : quiet ? 'Try' : run ? 'Try again' : 'Try content'}
      <span className="sr-only">: {screen.title}</span>
    </button>
  );
}

/** What a run cannot vouch for: limits its values may not respect, and fields it never saw. */
export function Unknown({ run }: { run: Run | undefined }) {
  if (!run || run.unknown.length + run.unseen.length === 0) return null;
  return (
    <div className="dz-tryunknown">
      {run.unseen.length > 0 && <p>Not tried, because the screen does not show them: {run.unseen.join(', ')}.</p>}
      {run.unknown.length > 0 && <p>Not understood in the schema, so not respected: {run.unknown.join(', ')}.</p>}
    </div>
  );
}

/** Said where a viewport breaks with the other kind of text than the line is about. */
const kindOf = (value: Value) => (value.id === 'word' ? ' in one word' : ` with ${value.label}`);

/** "Phone from 7, Desktop from 45". */
export const widthsOf = ({ from, value: shown }: Stage) =>
  from
    .map(({ viewport, size, value }) => {
      const other = value.id === shown.id ? '' : kindOf(value);
      return size === undefined ? `${viewport.label}${other}` : `${viewport.label} from ${size}${other}`;
    })
    .join(', ');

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
