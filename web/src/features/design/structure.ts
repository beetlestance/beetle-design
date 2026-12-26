/* One screen in flight, no queue of cloned versions. A busy, unsupported or
   failed worker always falls back to the existing DOM pass. */
import { count } from './background.js';
let worker: Worker | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let blocked = false;

function release() {
  worker?.terminate();
  worker = undefined;
  clearTimeout(idle);
}

export function analyse(html: string, signal: AbortSignal): Promise<Set<string> | null> {
  if (
    busy ||
    blocked ||
    signal.aborted ||
    html.length > 512 * 1024 ||
    /<bd-use\b|data-(?:each|k|v|attr-|mark-|bind-)\b/i.test(html)
  )
    return Promise.resolve(null);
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
    const finish = (answer: string[] | null) => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      thread.onmessage = null;
      thread.onerror = null;
      busy = false;
      count('structure', performance.now() - start);
      idle = setTimeout(release, 5000);
      resolve(answer && new Set(answer));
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
    thread.onmessage = ({ data }: MessageEvent<string[] | null>) => finish(data);
    signal.addEventListener('abort', cancel, { once: true });
    try {
      thread.postMessage(html);
    } catch {
      cancel();
    }
  });
}
