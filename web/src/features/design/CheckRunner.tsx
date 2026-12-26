/* The hidden check frame: `/frame/check.html` in the live frame's sandbox. It draws and checks one
   job after another and records what each found. One that does not answer is recorded as not
   checked, and the frame starts again. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { parseFromFrame, type FromFrame, type ToFrame } from '../../../frame/protocol.js';
import { known, record, resultOf, useResults, type CheckJob } from './checkStore.js';
import { useKeptChanges } from './results.js';
import { FRAMES } from './frames.js';
import { drawingOf, type Design } from './model.js';
import { sharing } from './sharing.js';
import { workers } from './workers.js';

const START_MS = 15_000;
const JOB_MS = 30_000;

const onVisible = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed);
  return () => document.removeEventListener('visibilitychange', changed);
};

/** Hears this frame only, and only well-formed messages. */
function useHeard(frame: RefObject<HTMLIFrameElement | null>, on: (message: FromFrame) => void) {
  const latest = useRef(on);
  useLayoutEffect(() => {
    latest.current = on;
  });
  useLayoutEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = parseFromFrame(event.data);
      if (message) latest.current(message);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frame]);
}

interface FrameProps {
  design: Design;
  jobs: CheckJob[];
  /** The frame stopped answering, or left its page. */
  onLost: () => void;
}

function CheckFrame({ design, jobs, onLost }: FrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const results = useResults(design.versionId);
  // A tab in the background lays out late and slowly: it waits until it is looked at.
  const visible = useSyncExternalStore(onVisible, () => document.visibilityState === 'visible');
  // What may have been found before is not checked until it is known not to have been.
  useKeptChanges();
  const waiting = visible ? jobs.filter((j) => !resultOf(results, j) && known(design, j)) : [];
  const job = waiting[0];
  const drawing = useMemo(() => job && drawingOf(design, job), [design, job]);
  /** What was asked of the frame last: only its answer counts, and for this job. */
  const asked = useRef<{ key: number; job: CheckJob | undefined }>({ key: 0, job: undefined });
  const loads = useRef(0);

  const post = (message: ToFrame) => frame.current?.contentWindow?.postMessage(message, '*');
  const [sent] = useState(() => sharing(post));
  const failed = (which: CheckJob[], reason: string, loads = true) =>
    record(design, which, { loads, reason, findings: [], dropped: 0 });

  useHeard(frame, (message) => {
    if (message.type === 'ready') {
      sent.forget();
      return setReady(true);
    }
    if (message.type === 'unshared') return sent.again(message.key);
    const { key, job: at } = asked.current;
    if (!at || !('key' in message) || message.key !== key) return;
    if (message.type === 'checked') {
      const { reason, findings, dropped } = message;
      record(design, [at], { loads: true, reason, findings, dropped });
    } else if (message.type === 'result') {
      if (message.ok) post({ bd: 1, type: 'check', key, width: at.viewport.width, colourOnly: at.colourOnly });
      else failed([at], message.reason ?? 'no reason given', false);
    }
  });

  useEffect(() => {
    if (!job || !drawing) return undefined;
    if (!drawing.ok) return failed([job], drawing.reason, false);
    if (ready) {
      asked.current = { key: asked.current.key + 1, job };
      sent.load({ ...drawing.payload, key: asked.current.key });
    }
    // A page that never starts (blocked or missing) fails every job at once, not one by one.
    const timer = setTimeout(
      () => {
        if (ready) failed([job], 'The checks did not finish.');
        else failed(waiting, 'The check page did not start.');
        onLost();
      },
      ready ? JOB_MS : START_MS,
    );
    return () => clearTimeout(timer);
    // A job starts once, when the frame is ready for it.
  }, [job?.key, drawing, ready]);

  const viewport = (job ?? jobs[0])?.viewport ?? design.file.viewports[0];
  return (
    <iframe
      ref={frame}
      className="dz-iframe is-inert"
      sandbox="allow-scripts"
      src={FRAMES.check}
      title="Checks"
      style={{ width: viewport?.width, height: viewport?.height }}
      tabIndex={-1}
      // A second load is the page having left the runtime.
      onLoad={() => {
        loads.current += 1;
        if (loads.current === 1) return;
        if (job) failed([job], 'The page left the check frame.');
        onLost();
      }}
    />
  );
}

/** The check page is large: it is closed once nothing is left to check, after long enough that the
    next combination someone steps to finds it still open. */
const IDLE_MS = 10_000;

/** True while `on`, and for `ms` after. */
function useLinger(on: boolean, ms: number) {
  const [held, setHeld] = useState(on);
  if (on && !held) setHeld(true);
  useEffect(() => {
    if (on || !held) return undefined;
    const timer = setTimeout(() => setHeld(false), ms);
    return () => clearTimeout(timer);
  }, [on, held, ms]);
  return on || held;
}

/** Checks `jobs` in order. Put it on the page while its results are looked at. */
export function CheckRunner({ design, jobs }: { design: Design; jobs: CheckJob[] }) {
  const [lives, setLives] = useState<number[]>(() => Array.from({ length: workers() }, () => 0));
  const results = useResults(design.versionId);
  useKeptChanges();
  const open = useLinger(
    jobs.some((job) => !resultOf(results, job) && known(design, job)),
    IDLE_MS,
  );
  if (!open || jobs.length === 0) return null;
  // Never more pages than there are jobs to share out.
  const pages = lives.slice(0, jobs.length);
  return (
    <div className="dz-hidden" aria-hidden="true">
      {pages.map((life, n) => (
        <CheckFrame
          key={`${n} ${life}`}
          design={design}
          jobs={jobs.filter((_, i) => i % pages.length === n)}
          onLost={() => setLives((all) => all.map((l, i) => (i === n ? l + 1 : l)))}
        />
      ))}
    </div>
  );
}
