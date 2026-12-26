/* All hidden measurement pages share these slots. Keep a warm sandbox only
   while its slot is unused. A different kind of page replaces it immediately. */
import { quiet } from './quiet.js';
import { workers } from './workers.js';

type Kind = 'preview' | 'review' | 'break' | 'checks' | 'compare';
const priority: Record<Kind, number> = { preview: 0, review: 1, break: 2, checks: 2, compare: 3 };
type Page = { close(): void };
type Factory<T extends Page> = new () => T;
interface Slot {
  busy: boolean;
  page?: Page;
  timer?: ReturnType<typeof setTimeout>;
}
interface Request {
  kind: Kind;
  since: number;
  accepts: (page: Page | undefined) => boolean;
  start: (slot: Slot) => void;
}
const slots: Slot[] = [];
const waiting: Request[] = [];
let coolUntil = 0;
let peak = 0;
const stats = new Map<string, { count: number; ms: number }>();

export function count(name: string, ms = 0) {
  const row = stats.get(name) ?? { count: 0, ms: 0 };
  row.count++;
  row.ms += ms;
  stats.set(name, row);
}

// Aggregate counters only. Never record project data or retain trace entries.
export function backgroundStats() {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return {
    limit: limit(),
    queued: waiting.length,
    active: slots.filter((s) => s.busy).length,
    mounted: slots.filter((s) => s.page).length,
    peak,
    mainHeapBytes: memory?.usedJSHeapSize,
    totals: Object.fromEntries([...stats].map(([key, row]) => [key, { ...row }])),
  };
}
if (import.meta.env?.DEV) Object.assign(window, { designBackgroundStats: backgroundStats });

if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      count('long task', entry.duration);
      coolUntil = performance.now() + 2000;
    }
  }).observe({ type: 'longtask' });
}
const limit = () => (performance.now() < coolUntil ? 1 : workers());
function discard(slot: Slot) {
  clearTimeout(slot.timer);
  slot.page?.close();
  delete slot.page;
}
function drain() {
  const max = limit();
  while (waiting.length && slots.filter((s) => s.busy).length < max) {
    const rank = (r: Request) => priority[r.kind] - Math.floor((performance.now() - r.since) / 2000);
    waiting.sort((a, b) => rank(a) - rank(b));
    const request = waiting.shift();
    if (!request) return;
    const available = slots.filter((s) => !s.busy);
    const slot = available.find((s) => request.accepts(s.page)) ?? available[0] ?? { busy: false };
    if (!slots.includes(slot)) slots.push(slot);
    slot.busy = true;
    clearTimeout(slot.timer);
    request.start(slot);
  }
}
function reserve(kind: Kind, make: Factory<Page>, signal?: AbortSignal) {
  return new Promise<Slot>((resolve, reject) => {
    const abort = () => {
      const at = waiting.indexOf(request);
      if (at >= 0) waiting.splice(at, 1);
      reject(signal?.reason);
    };
    const request: Request = {
      kind,
      accepts: (page) => page instanceof make,
      since: performance.now(),
      start: (slot) => {
        signal?.removeEventListener('abort', abort);
        count(kind + ' wait', performance.now() - request.since);
        resolve(slot);
      },
    };
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    waiting.push(request);
    drain();
  });
}
export async function borrow<T extends Page>(kind: Kind, make: Factory<T>, signal: AbortSignal) {
  await quiet(undefined, signal);
  const slot = await reserve(kind, make, signal);
  const start = performance.now();
  let released = false;
  const stop = () => release(true);
  function release(broken = false) {
    if (released) return;
    released = true;
    signal.removeEventListener('abort', stop);
    if (broken) discard(slot);
    count(kind, performance.now() - start);
    slot.busy = false;
    slot.timer = setTimeout(() => discard(slot), 1000);
    drain();
  }
  try {
    await quiet(undefined, signal);
    signal.throwIfAborted();
    if (!(slot.page instanceof make)) {
      discard(slot);
      slot.page = new make();
    }
    peak = Math.max(peak, slots.filter((s) => s.page).length);
    signal.addEventListener('abort', stop, { once: true });
    return { page: slot.page as T, release };
  } catch (error) {
    release(true);
    throw error;
  }
}

export async function background<T extends Page, R>(
  kind: Kind,
  make: Factory<T>,
  run: (page: T) => Promise<R>,
  signal: AbortSignal,
) {
  const slot = await borrow(kind, make, signal);
  try {
    signal.throwIfAborted();
    return await run(slot.page);
  } catch (error) {
    slot.release(true);
    throw error;
  } finally {
    slot.release();
  }
}

export async function yieldWork() {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (scheduler?.yield) await scheduler.yield();
  else await new Promise<void>((resolve) => setTimeout(resolve, 0));
}
