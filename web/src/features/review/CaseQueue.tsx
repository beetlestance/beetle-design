import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { QueueEntry, ReviewModel } from './model.js';
import { hasProblems } from './model.js';
import { RevisionCounts } from './RevisionCounts.js';

const GROUPS = { problems: 'Problems', rest: 'Everything else' } as const;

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

function Rows({ model, current, onPick }: { model: ReviewModel; current: string; onPick: (id: string) => void }) {
  const rows: ReactNode[] = [];
  let group: QueueEntry['group'] | undefined;
  for (const { item, group: g } of model.queue) {
    if (g !== group) {
      group = g;
      const n = model.queue.filter((e) => e.group === g).length;
      rows.push(
        <li key={`group-${g}`} className="q-group">
          <span>{GROUPS[g]}</span>
          <span>{n}</span>
        </li>,
      );
    }
    const problems = hasProblems(model.problemsOf(item.id));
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
          {problems && <span className="qi-flag">problems</span>}
        </button>
      </li>,
    );
  }
  return rows;
}

/** All cases, dropped below the review loop. Opens with focus on the current case. */
export function CaseQueue(props: {
  model: ReviewModel;
  current: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { model, current, onPick, onClose } = props;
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
        <button type="button" className="btn ghost" onClick={onClose} title="Close (l or Escape)">
          Close
        </button>
      </div>
      <RevisionCounts summary={model.revision.summary} />
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- arrow keys move focus between the buttons inside */}
      <ol ref={list} aria-label="Cases, problems first" onKeyDown={moveFocus}>
        <Rows model={model} current={current} onPick={onPick} />
      </ol>
    </section>
  );
}
