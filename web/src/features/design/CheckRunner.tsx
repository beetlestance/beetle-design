/* The hidden check frame: `/frame/check.html` in the live frame's sandbox. It draws and checks one
   job after another and records what each found. One that does not answer is recorded as not
   checked, and the frame starts again. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { parseFromFrame, type FromFrame, type ToFrame } from '../../../frame/protocol.js';
import { record, resultOf, useResults, type CheckJob } from './checkStore.js';
import { drawingOf, type Design } from './model.js';

const CHECK_URL = '/frame/check.html';
const START_MS = 15_000;
const JOB_MS = 30_000;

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
  const job = jobs.find((j) => !resultOf(results, j));
  const drawing = useMemo(() => job && drawingOf(design, job), [design, job]);
  const key = useRef(0);
  const loads = useRef(0);

  const post = (message: ToFrame) => frame.current?.contentWindow?.postMessage(message, '*');
  const failed = (reason: string, which = job ? [job] : []) =>
    record(design.versionId, which, { loads: true, reason, findings: [] });
  const refused = (at: CheckJob, reason: string) =>
    record(design.versionId, [at], { loads: false, reason, findings: [] });

  useHeard(frame, (message) => {
    if (message.type === 'ready') setReady(true);
    else if (!job || message.key !== key.current) return;
    else if (message.type === 'checked')
      record(design.versionId, [job], { loads: true, reason: message.reason, findings: message.findings });
    else if (message.type !== 'result') return;
    else if (message.ok)
      post({ bd: 1, type: 'check', key: key.current, width: job.viewport.width, colourOnly: job.colourOnly });
    else refused(job, message.reason ?? 'no reason given');
  });

  useEffect(() => {
    if (!job || !drawing) return undefined;
    if (!drawing.ok) return refused(job, drawing.reason);
    if (ready) {
      key.current += 1;
      post({ bd: 1, type: 'load', payload: { ...drawing.payload, key: key.current } });
    }
    // A page that never starts (blocked or missing) fails every job at once, not one by one.
    const timer = setTimeout(
      () => {
        failed(ready ? 'The checks did not finish.' : 'The check page did not start.', ready ? [job] : jobs);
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
      src={CHECK_URL}
      title="Checks"
      style={{ width: viewport?.width, height: viewport?.height }}
      tabIndex={-1}
      // A second load is the page having left the runtime.
      onLoad={() => {
        loads.current += 1;
        if (loads.current === 1) return;
        failed('The page left the check frame.');
        onLost();
      }}
    />
  );
}

/** Checks `jobs` in order. Put it on the page while its results are looked at. */
export function CheckRunner({ design, jobs }: { design: Design; jobs: CheckJob[] }) {
  const [life, setLife] = useState(0);
  if (jobs.length === 0) return null;
  return (
    <div className="dz-hidden" aria-hidden="true">
      <CheckFrame key={life} design={design} jobs={jobs} onLost={() => setLife((n) => n + 1)} />
    </div>
  );
}
