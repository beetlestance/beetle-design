import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Segment } from './Dock.js';
import type { QueueEntry, ReviewModel } from './model.js';
import { hasProblems } from './model.js';
import { RevisionCounts } from './RevisionCounts.js';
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
  model: ReviewModel;
  queue: QueueEntry[];
  marksOf: Marks;
  current: string;
  order: QueueOrder;
  onPick: (id: string) => void;
}

function Rows({ model, queue, marksOf, current, order, onPick }: RowsProps) {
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
    const problems = hasProblems(model.problemsOf(item.id));
    const marks = marksOf(item.id);
    rows.push(
      <li key={item.id}>
        <button
          type="button"
          className="qi"
          aria-current={item.id === current ? 'true' : undefined}
          onClick={() => onPick(item.id)}
        >
          <span className="qi-name">{item.title}</span>
          <span className="qi-id">{item.id}</span>
          <span className="qi-flags">
            {problems && <span className="is-warn">problems</span>}
            {marks.map(([tone, text]) => (
              <span key={text} className={tone}>
                {text}
              </span>
            ))}
          </span>
        </button>
      </li>,
    );
  }
  return rows;
}

const ORDERS: [QueueOrder, string, string][] = [
  ['review', 'Review order', 'Review order: fixed and changed comments, then problems, then open comments'],
  ['section', 'Sections', 'Section order: the case list as written'],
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
  model: ReviewModel;
  queue: QueueEntry[];
  marksOf: Marks;
  current: string;
  order: QueueOrder;
  onOrder: (order: QueueOrder) => void;
}

/** All cases, dropped below the review loop. Opens with focus on the current case. */
export function CaseQueue(props: QueueProps & { onPick: (id: string) => void; onClose: () => void }) {
  const { model, queue, marksOf, current, order, onOrder, onPick, onClose } = props;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const here = list.current?.querySelector<HTMLButtonElement>('button[aria-current="true"]');
    (here ?? list.current?.querySelector<HTMLButtonElement>('button.qi'))?.focus();
    here?.scrollIntoView?.({ block: 'center' });
  }, []);
  return (
    <section className="rv-queue" aria-labelledby="queue-title">
      <div className="queue-head">
        <h2 id="queue-title">All cases</h2>
        <button type="button" className="btn ghost" onClick={onClose} {...tip('Close (l or Escape)')}>
          Close
        </button>
      </div>
      <div className="queue-order">
        <OrderChoice order={order} onOrder={onOrder} />
      </div>
      <RevisionCounts summary={model.revision.summary} />
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- arrow keys move focus between the buttons inside */}
      <ol
        ref={list}
        aria-label={order === 'section' ? 'Cases, in section order' : 'Cases, in review order'}
        onKeyDown={moveFocus}
      >
        <Rows model={model} queue={queue} marksOf={marksOf} current={current} order={order} onPick={onPick} />
      </ol>
    </section>
  );
}
