/* The hidden check frame: `/frame/check.html` in the live frame's sandbox. It draws and checks one
   job after another and records what each found. Drawing and checking wait until the reader is
   still. One that does not answer is recorded as not checked, and the frame starts again. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { parseFromFrame, type FromFrame, type ToFrame } from '../../../frame/protocol.js';
import { known, record, resultOf, useResults, type CheckJob, type Results } from './checkStore.js';
import { readsStyles, recordReading, unread, useReadingChanges } from './readingStore.js';
import { useKeptChanges } from './results.js';
import { FRAMES } from './frames.js';
import { drawingOf, type Design } from './model.js';
import { quiet } from './quiet.js';
import { sharing } from './sharing.js';
import type { Coverage } from './useCoverage.js';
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
  still?: number | undefined;
  loaded?: Coverage['results'] | undefined;
  /** Also read what each drawing uses, for Styles in use. */
  readings?: boolean | undefined;
  /** The frame stopped answering, or left its page. */
  onLost: () => void;
}

/** One step of the frame's work at a time: it starts when the reader is still, and `late` is called
    if no other step replaces it in time. */
function useStep(still: number | undefined) {
  const current = useRef<{ timer?: ReturnType<typeof setTimeout> }>({});
  return useState(() => {
    const drop = () => {
      clearTimeout(current.current.timer);
      current.current = {};
    };
    const next = (start: () => void, ms: number, late: () => void) => {
      drop();
      const step = current.current;
      void quiet(still).then(() => {
        if (step !== current.current) return;
        start();
        step.timer = setTimeout(late, ms);
      });
    };
    return { next, drop };
  })[0];
}

/** Whether this job is still to be drawn: to be checked, or checked before and still to be read. */
function isOpen({ design, loaded, readings }: Omit<FrameProps, 'jobs' | 'onLost'>, results: Results, job: CheckJob) {
  if (loaded && !loaded.get(job.combo)?.ok) return false;
  const result = resultOf(results, job);
  // What may have been found before is not checked until it is known not to have been.
  if (!result) return known(design, job);
  return !!readings && result.reason === null && unread(design, job);
}

/** The job the frame was last asked for, and how to say what came of it. */
interface Asked {
  design: Design;
  readings: boolean;
  results: Results;
  post: (message: ToFrame) => void;
  step: ReturnType<typeof useStep>;
  failed: (which: CheckJob[], reason: string, loads?: boolean) => void;
  onLost: () => void;
}

const unfinished =
  (which: CheckJob, { failed, onLost }: Pick<Asked, 'failed' | 'onLost'>) =>
  () => {
    failed([which], 'The checks did not finish.');
    onLost();
  };

/** An answer about the job asked: drawn, it is checked when the reader is still; checked, it is kept. */
function answered(message: FromFrame & { key: number }, at: CheckJob, asked: Asked) {
  const { design, post, step, ...to } = asked;
  const wanted = asked.readings && readsStyles(design, at);
  if (message.type === 'checked') {
    const { reason, findings, dropped, styles } = message;
    // Drawn again for its reading alone: what was found of it stands.
    const before = resultOf(asked.results, at);
    if (!before) record(design, [at], { loads: true, reason, findings, dropped });
    if (wanted && (styles || before)) recordReading(design, at, styles);
  } else if (message.type === 'result') {
    if (!message.ok) return to.failed([at], message.reason ?? 'no reason given', false);
    const { key } = message;
    const { viewport, colourOnly } = at;
    const check = () => post({ bd: 1, type: 'check', key, width: viewport.width, colourOnly, styles: wanted });
    step.next(check, JOB_MS, unfinished(at, to));
  }
}

function CheckFrame({ design, jobs, onLost, loaded, still, readings = false }: FrameProps) {
  const step = useStep(still);
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const results = useResults(design.versionId);
  // A tab in the background lays out late and slowly: it waits until it is looked at.
  const visible = useSyncExternalStore(onVisible, () => document.visibilityState === 'visible');
  useKeptChanges(design.project, 'checks');
  useReadingChanges(design);
  const waiting = (j: CheckJob) => isOpen({ design, loaded, readings }, results, j);
  const job = visible ? jobs.find(waiting) : undefined;
  const drawing = useMemo(() => job && drawingOf(design, job), [design, job]);
  /** What was asked of the frame last: only its answer counts, and for this job. */
  const asked = useRef<{ key: number; job: CheckJob | undefined }>({ key: 0, job: undefined });
  const loads = useRef(0);

  const post = (message: ToFrame) => frame.current?.contentWindow?.postMessage(message, '*');
  const [sent] = useState(() => sharing(post));
  const failed = (which: CheckJob[], reason: string, loads = true) => {
    const fresh = which.filter((j) => !resultOf(results, j));
    // One checked before and drawn again to be read keeps what was found, and has no reading.
    for (const j of which) if (!fresh.includes(j)) recordReading(design, j, undefined);
    if (fresh.length) record(design, fresh, { loads, reason, findings: [], dropped: 0 });
  };

  useHeard(frame, (message) => {
    if (message.type === 'ready') {
      sent.forget();
      return setReady(true);
    }
    if (message.type === 'unshared') return sent.again(message.key);
    const { key, job: at } = asked.current;
    if (at && 'key' in message && message.key === key)
      answered(message, at, { design, readings, results, post, step, failed, onLost });
  });

  useEffect(() => {
    if (!job || !drawing) return undefined;
    if (!drawing.ok) return failed([job], drawing.reason, false);
    if (ready) {
      const load = () => {
        asked.current = { key: asked.current.key + 1, job };
        sent.load({ ...drawing.payload, key: asked.current.key });
      };
      step.next(load, JOB_MS, unfinished(job, { failed, onLost }));
      return () => {
        step.drop();
        asked.current = { key: asked.current.key, job: undefined };
      };
    }
    // A page that never starts (blocked or missing) fails every job at once, not one by one.
    const timer = setTimeout(() => {
      failed(jobs.filter(waiting), 'The check page did not start.');
      onLost();
    }, START_MS);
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
export function CheckRunner({ design, jobs, loaded, still, readings }: Omit<FrameProps, 'onLost'>) {
  const [lives, setLives] = useState<number[]>(() => Array.from({ length: workers() }, () => 0));
  const results = useResults(design.versionId);
  useKeptChanges(design.project, 'checks');
  useReadingChanges(design);
  const open = useLinger(
    jobs.some((job) => isOpen({ design, loaded, readings }, results, job)),
    IDLE_MS,
  );
  // Keep a combination on the same worker as more load results arrive.
  const lanes = useMemo(
    () =>
      Array.from({ length: Math.min(lives.length, jobs.length) }, (_, n) =>
        jobs.filter((_, i) => i % lives.length === n),
      ),
    [lives.length, jobs],
  );
  if (!open || jobs.length === 0) return null;
  // Never more pages than there are jobs to share out.
  const pages = lives.slice(0, jobs.length);
  return (
    <div className="dz-hidden dz-probe" inert aria-hidden="true">
      {pages.map((life, n) => (
        <CheckFrame
          key={`${n} ${life}`}
          design={design}
          still={still}
          loaded={loaded}
          readings={readings}
          jobs={lanes[n] ?? []}
          onLost={() => setLives((all) => all.map((l, i) => (i === n ? l + 1 : l)))}
        />
      ))}
    </div>
  );
}
