/* A single in-flight screen. Reuse shared inputs by identity and discard the
   worker on cancellation, timeout, failure, or five seconds of inactivity. */
import type { LoadPayload } from '../../../frame/protocol.js';
import { count } from './background.js';
import type { Answer, Report, Request } from './structure.worker.js';
import { needsRules, primeRules } from './styles.js';
let worker: Worker | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let blocked = false;
let componentsRef: WeakRef<object> | undefined;
let schemaRef: WeakRef<object> | undefined;
type Page = Omit<LoadPayload, 'key'>;

// Bound the extra copy before posting it. Count once per immutable library.
const fits = new WeakMap<object, boolean>();
function fitsWorker({ components, screen }: Page) {
  if (screen.length > 1024 * 1024) return false;
  let small = fits.get(components);
  if (small === undefined) {
    small = Object.values(components).reduce((sum, text) => sum + text.length, 0) <= 2 * 1024 * 1024;
    fits.set(components, small);
  }
  return small;
}
function release() {
  worker?.terminate();
  worker = undefined;
  componentsRef = schemaRef = undefined;
  clearTimeout(idle);
}

function request({ components, schema, screen, screenPath, fixture, state, css }: Page): Request {
  const page = { screen, screenPath, fixture, ...(state === undefined ? {} : { state }) };
  const job: Request = { page };
  if (componentsRef?.deref() !== components || schemaRef?.deref() !== schema) {
    job.shared = { components, schema };
    componentsRef = new WeakRef(components);
    schemaRef = new WeakRef(schema);
  }
  if (css.length <= 512 * 1024 && needsRules(css)) job.css = css;
  return job;
}

export function analyse(payload: Page, signal: AbortSignal): Promise<Report | null> {
  if (busy || blocked || signal.aborted || !fitsWorker(payload)) return Promise.resolve(null);
  clearTimeout(idle);
  try {
    worker ??= new Worker(new URL('./structure.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    blocked = true;
    return Promise.resolve(null);
  }
  busy = true;
  const thread = worker;
  const start = performance.now();
  return new Promise((resolve) => {
    const finish = (answer: Report | null) => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      thread.onmessage = null;
      thread.onerror = null;
      busy = false;
      count('structure', performance.now() - start);
      idle = setTimeout(release, 5000);
      resolve(answer);
    };
    const cancel = () => {
      finish(null);
      release();
    };
    const timeout = setTimeout(cancel, 3000);
    thread.onerror = () => {
      blocked = true;
      cancel();
    };
    thread.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.rules) primeRules(payload.css, data.rules);
      finish(data.page);
    };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      thread.postMessage(request(payload));
    } catch {
      cancel();
    }
  });
}
