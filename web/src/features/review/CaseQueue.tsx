import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Segment } from '../../components/Segment.js';
import type { QueueEntry } from './model.js';
import { markOf, type CaseReview, type Status } from './reviewState.js';
import type { QueueOrder } from './useViewPrefs.js';

const GROUPS: Record<QueueEntry['group'], string> = {
  waiting: 'Fixed, waiting for you',
  changed: 'Changed since comment',
  problems: 'Problems',
  open: 'Open comments',
  rest: 'Everything else',
};

/** A case's review status as short marks with their status tone. */
export type Marks = (caseId: string) => [tone: string, text: string][];

/** A case's review: its decision and comment counts. */
export type ReviewOf = (caseId: string) => CaseReview;

const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

/** Up and Down move between cases, Home and End jump to the ends. */
function moveFocus(event: KeyboardEvent<HTMLOListElement>) {
  const keys: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity };
  const step = keys[event.key];
  if (step === undefined) return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.qi')];
  const at = items.indexOf(document.activeElement as HTMLButtonElement);
  const next = Number.isFinite(step)
    ? Math.min(items.length - 1, Math.max(0, at + step))
    : step < 0
      ? 0
      : items.length - 1;
  items[next]?.focus();
}

interface RowsProps {
  queue: QueueEntry[];
  reviewOf: ReviewOf;
  current: string;
  order: QueueOrder;
  onPick: (id: string) => void;
}

const MARK: Record<Status, string> = {
  approved: 'Approved',
  changes: 'Changes requested',
  fixed: 'Fixed, check it',
  undecided: 'Not reviewed',
};

/** The counts at a row's end: fixed comments waiting for the reviewer, then open ones. */
function rowCounts(r: CaseReview): string {
  return [r.fixed > 0 && `${r.fixed} fixed`, r.open > 0 && `${r.open} open`].filter(Boolean).join(' · ');
}

/** As in the reference: a status circle (filled when decided) and the case id, with the counts
    of its comments at the end. The decision is said in words to assistive technology. */
function Rows({ queue, reviewOf, current, order, onPick }: RowsProps) {
  const rows: ReactNode[] = [];
  const headingOf = (e: QueueEntry) => (order === 'section' ? e.item.section : GROUPS[e.group]);
  let heading: string | undefined;
  for (const entry of queue) {
    const { item } = entry;
    const h = headingOf(entry);
    if (h !== heading) {
      heading = h;
      const n = queue.filter((e) => headingOf(e) === h).length;
      rows.push(
        <li key={`group-${h}`} className="q-group">
          <span>{h}</span>
          <span>{n}</span>
        </li>,
      );
    }
    const review = reviewOf(item.id);
    rows.push(
      <li key={item.id}>
        <button
          type="button"
          className="qi"
          aria-current={item.id === current ? 'true' : undefined}
          title={item.title}
          onClick={() => onPick(item.id)}
        >
          <span className={`qi-mark is-${markOf(review.status)}`} aria-hidden="true" />
          <span className="qi-id">{item.id}</span>
          <span className="sr-only">{`, ${MARK[review.status]}`}</span>{' '}
          <span className="qi-n">{rowCounts(review)}</span>
        </button>
      </li>,
    );
  }
  return rows;
}

/** The review's progress over every case, as the reference words it. */
function progressOf(queue: QueueEntry[], reviewOf: ReviewOf): string {
  let approved = 0;
  let changes = 0;
  let open = 0;
  let waiting = 0;
  for (const { item } of queue) {
    const r = reviewOf(item.id);
    if (r.status === 'approved') approved++;
    if (r.status === 'changes') changes++;
    open += r.open;
    waiting += r.fixed;
  }
  const line = `${approved} approved · ${changes} changes · ${plural(open, 'open comment')}`;
  return waiting > 0 ? `${line} · ${waiting} waiting for you` : line;
}

const ORDERS: [QueueOrder, string, string][] = [
  ['review', 'Problems first', 'Problems first: fixed and changed comments, then problems, then open comments'],
  ['section', 'Section order', 'Section order: the case list as written'],
];

/** The two queue orders of the viewer plan, chosen here and remembered. */
function OrderChoice({ order, onOrder }: { order: QueueOrder; onOrder: (order: QueueOrder) => void }) {
  return (
    <Segment
      label="Order"
      choices={ORDERS.map(([key, label, title]) => ({
        key,
        label,
        title,
        pressed: order === key,
        onPick: () => onOrder(key),
      }))}
    />
  );
}

export interface QueueProps {
  queue: QueueEntry[];
  reviewOf: ReviewOf;
  current: string;
  order: QueueOrder;
  onOrder: (order: QueueOrder) => void;
  /** Export comments, the review's whole-project action at the panel's foot; none while unavailable. */
  onExport?: (() => void) | undefined;
}

/** All cases, dropped below the review loop. Opens with focus on the current case. */
export function CaseQueue(props: QueueProps & { onPick: (id: string) => void; onClose: () => void }) {
  const { queue, reviewOf, current, order, onOrder, onPick, onClose, onExport } = props;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const here = list.current?.querySelector<HTMLButtonElement>('button[aria-current="true"]');
    (here ?? list.current?.querySelector<HTMLButtonElement>('button.qi'))?.focus();
    here?.scrollIntoView?.({ block: 'center' });
  }, []);
  return (
    <section className="rv-queue" aria-labelledby="queue-title">
      <div className="queue-head">
        <div className="queue-title">
          <h2 id="queue-title">All cases</h2>
          <button
            type="button"
            className="icon-btn panel-x"
            aria-label="Close All cases"
            onClick={onClose}
            {...tip('Close (l or Escape)')}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="queue-order">
          <OrderChoice order={order} onOrder={onOrder} />
        </div>
        <p className="queue-progress">{progressOf(queue, reviewOf)}</p>
      </div>
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- arrow keys move focus between the buttons inside */}
      <ol
        ref={list}
        aria-label={order === 'section' ? 'Cases, in section order' : 'Cases, in review order'}
        onKeyDown={moveFocus}
      >
        <Rows queue={queue} reviewOf={reviewOf} current={current} order={order} onPick={onPick} />
      </ol>
      {onExport && (
        <div className="queue-foot">
          <button type="button" className="btn ghost" onClick={onExport} {...tip('Export comments (e)')}>
            Export comments
          </button>
          <span className="queue-foot-hint">Open comments, every case</span>
          <kbd aria-hidden="true">e</kbd>
        </div>
      )}
    </section>
  );
}
