/* One measured window for the page (Home) or a scrolling panel (Matrix).
   Keep a focused row even after a jump and collapse each skipped range to one gap. */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

interface Row {
  key: string;
  kind: string;
  estimate: number;
}
interface Props<T extends Row> {
  rows: T[];
  root: HTMLElement | null;
  layout: string;
  render: (row: T, index: number) => ReactNode;
}

function bounds(rows: Row[], sizes: Map<string, number>) {
  const positions = [0];
  let total = 0;
  const typical = new Map<string, number>();
  for (const row of rows) {
    const height = sizes.get(row.key);
    if (height && !typical.has(row.kind)) typical.set(row.kind, height);
  }
  for (const row of rows) {
    total += sizes.get(row.key) ?? typical.get(row.kind) ?? row.estimate;
    positions.push(total);
  }
  return positions;
}

function indexAt(positions: number[], y: number) {
  let lo = 0;
  let hi = positions.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((positions[mid + 1] ?? Infinity) <= y) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function useWindow(rows: Row[], root: HTMLElement | null, layout: string) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [revision, update] = useState(0);
  const sizes = useMemo(() => new Map<string, number>(), [rows, width, layout]);
  const positions = useMemo(() => bounds(rows, sizes), [rows, sizes, revision]);
  const [range, setRange] = useState({ start: 0, end: 6 });

  useLayoutEffect(() => {
    const list = box.current;
    if (!list) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const outer = root?.getBoundingClientRect();
      const top = (outer?.top ?? 0) - list.getBoundingClientRect().top;
      const start = Math.min(Math.max(0, rows.length - 1), indexAt(positions, top - 240));
      const end = Math.min(rows.length, indexAt(positions, top + (outer?.height ?? window.innerHeight) + 240) + 1);
      setRange((old) => (old.start === start && old.end === end ? old : { start, end }));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(read);
    };
    const resize = new ResizeObserver(() => {
      setWidth(list.clientWidth);
      schedule();
    });
    resize.observe(list);
    if (root) resize.observe(root);
    const target = root ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    read();
    return () => {
      resize.disconnect();
      target.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [root, positions, rows.length]);

  useLayoutEffect(() => {
    const list = box.current;
    if (!list) return;
    const items = list.querySelectorAll<HTMLElement>(':scope > [data-window-key]');
    const measure = () => {
      let changed = false;
      for (const item of items) {
        const key = item.dataset.windowKey;
        const height = item.getBoundingClientRect().height;
        if (!key || !height || sizes.get(key) === height) continue;
        sizes.set(key, height);
        const index = Number(item.dataset.windowIndex);
        // Most rows have the same pitch. Avoid rebuilding the entire index as each comes into view.
        if ((positions[index + 1] ?? 0) - (positions[index] ?? 0) !== height) changed = true;
      }
      if (changed) update((n) => n + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const item of items) observer.observe(item);
    return () => observer.disconnect();
  });
  return { box, positions, ...range };
}

function ranges(start: number, end: number, pinned: number, count: number) {
  const spans: [number, number][] = [[Math.min(start, count), Math.min(end, count)]];
  if (pinned >= 0 && pinned < start) spans.unshift([pinned, pinned + 1]);
  if (pinned >= end && pinned < count) spans.push([pinned, pinned + 1]);
  return spans;
}

export function WindowRows<T extends Row>({ rows, root, layout, render }: Props<T>) {
  const { box, positions, start, end } = useWindow(rows, root, layout);
  const [focus, setFocus] = useState<string>();
  const jump = useRef<{ index: number; back: boolean } | null>(null);
  useLayoutEffect(() => {
    const move = jump.current;
    if (!move) return;
    const row = box.current?.querySelector<HTMLElement>(`[data-window-index="${move.index}"]`);
    if (!row) return;
    jump.current = null;
    const links = row.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)');
    const target = links[move.back ? links.length - 1 : 0] ?? row;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
  });
  const content: ReactNode[] = [];
  function gap(from: number, to: number) {
    if (to <= from) return;
    const height = (positions[to] ?? 0) - (positions[from] ?? 0);
    const enter = (back: boolean) => {
      const index = back ? to - 1 : from;
      jump.current = { index, back };
      setFocus(rows[index]?.key);
    };
    content.push(
      <div key={'gap:' + from} style={{ height }}>
        <button
          type="button"
          className="sr-only"
          onClick={() => enter(false)}
          onFocus={(event) => {
            const previous = event.relatedTarget;
            const back =
              previous instanceof Node &&
              Boolean(event.currentTarget.compareDocumentPosition(previous) & Node.DOCUMENT_POSITION_FOLLOWING);
            enter(back);
          }}
        >
          Show rows {from + 1}–{to} of {rows.length}
        </button>
      </div>,
    );
  }
  let at = 0;
  const pinned = focus ? rows.findIndex((row) => row.key === focus) : -1;
  for (const [first, last] of ranges(start, end, pinned, rows.length)) {
    gap(at, first);
    for (let i = first; i < last; i++) {
      const row = rows[i];
      if (!row) continue;
      content.push(
        <div
          key={'row:' + row.key}
          style={{ display: 'flow-root' }}
          data-window-key={row.key}
          data-window-index={i}
          tabIndex={-1}
          onFocusCapture={() => setFocus(row.key)}
          onBlurCapture={() => {
            if (!jump.current) setFocus(undefined);
          }}
        >
          {render(row, i)}
        </div>,
      );
    }
    at = last;
  }
  gap(at, rows.length);
  return <div ref={box}>{content}</div>;
}
