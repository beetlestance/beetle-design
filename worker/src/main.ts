import { sweep } from './sweep.js';
import { analysis } from './analysis.js';
import { preview } from './preview.js';
import type { Session } from './surface.js';
import { createServer, type Socket } from 'node:net';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { channel, QUIET_MS, type Channel } from '@beetle-design/contracts/render';
import { canOverlap, count, metered, spent, timed } from './meter.js';
import { CheckTimeout, DRAWN_WITH, chrome } from './chrome.js';
import { archive, digest } from './images.js';
import { compare } from './compare.js';
import { list } from './list.js';

const socketPath = process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock';
const driver = readFileSync(new URL('./driver.js', import.meta.url), 'utf8');
const fonts = readFileSync(process.env.FONT_MANIFEST ?? '/app/fonts.sha256', 'utf8');
process.umask(0o077);
const images = archive(process.env.RENDER_CACHE ?? '/cache/render.sqlite');
// Even input reads need an idle page: Chromium can block its driver while
// the drawing's frame is busy. Comparison and shutdown own both pages.
type Page = 'current' | 'secondary' | 'both';
type Request = Page | 'either';
type Turn = { scope: string; page: Request; start: (page: Page) => void };
const pending: Turn[] = [];
// Each page at work, with since when.
const running = new Map<Page, number>();
let runningScope: string | undefined;
let retire = false;
// After two priority requests, run the oldest eligible turn. Only use spare
// capacity before a waiting comparison or project change.
let passed = 0;
function nextTurn() {
  if (running.has('both') || running.size === 2) return -1;
  const scope = pending[0]!.scope;
  if (running.size && (scope !== runningScope || active?.scope !== scope || !canOverlap())) return -1;
  if (passed < 2) {
    const priority = interactive(scope);
    if (priority >= 0) return priority;
  }
  return ordinary(scope);
}

function interactive(scope: string) {
  for (const [index, turn] of pending.entries()) {
    if (turn.scope !== scope) break;
    if (turn.page === 'either') return index;
  }
  return -1;
}

function ordinary(scope: string) {
  if (!running.size) return 0;
  for (const [index, turn] of pending.entries()) {
    if (turn.scope !== scope || turn.page === 'both') break;
    if (turn.page === 'either' || !running.has(turn.page)) return index;
  }
  return -1;
}

function reserve(request: Request): Page {
  if (request !== 'either') return request;
  // When both are idle, leave the first page available for a waiting check.
  const firstBusy = running.has('current') || (!running.size && pending[0]?.page === 'current');
  return firstBusy ? 'secondary' : 'current';
}

function advance() {
  if (retire) return;
  while (pending.length) {
    const index = nextTurn();
    if (index < 0) return;
    const next = pending.splice(index, 1)[0]!;
    runningScope = next.scope;
    clearTimeout(idle);
    if (index === 0) passed = 0;
    else if (next.page === 'either' && passed < 2) passed++;
    const page = reserve(next.page);
    running.set(page, Date.now());
    next.start(page);
  }
}
async function exclusive<T>(task: (page: Page) => Promise<T>, scope = '', request: Request = 'both') {
  const asked = performance.now();
  const page = await new Promise<Page>((start) => {
    pending.push({ scope, page: request, start });
    advance();
  });
  spent('waiting', performance.now() - asked);
  try {
    return await task(page);
  } finally {
    running.delete(page);
    if (!running.size) {
      // Never tear down a browser while its other page is in use.
      if (retire) {
        retire = false;
        void close();
      } else idle = setTimeout(close, 10000);
    }
    advance();
  }
}
// The immutable image records its bundled Headless Shell at build time.
// A custom browser still has to identify itself through the debugging pipe.
const manifest = '/app/chromium.product';
let product =
  process.env.CHROME === undefined && existsSync(manifest) ? readFileSync(manifest, 'utf8').trim() : undefined;
let active: { scope: string; browser: Awaited<ReturnType<typeof chrome>> } | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let closing = Promise.resolve();
// The next browser waits for this, so that two never share the memory limit.
function close() {
  clearTimeout(idle);
  if (active) closing = active.browser.close();
  active = undefined;
  return closing;
}
async function ensure(scope: string) {
  if (active?.scope !== scope) {
    await timed('browser', close);
    const browser = await timed('browser', () => chrome(driver, new AbortController().signal));
    count('browsers');
    if (product && product !== browser.product) {
      await browser.close();
      throw new Error('Renderer changed. Restart worker.');
    }
    active = { scope, browser };
    product = browser.product;
    advance();
  }
  return active.browser;
}
// An expired check may still be executing. Destroy its context before
// releasing the page, leaving the other lane undisturbed.
async function recover(error: unknown, scope: string, page: Page) {
  const instance = active?.browser;
  if (error instanceof CheckTimeout && page !== 'both' && instance && active?.scope === scope) {
    try {
      await timed('discard', () => instance.discard(page));
      count('pagesDiscarded');
      return;
    } catch {
      count('discardFailures');
    }
  }
  retire = true;
}

async function openSession(scope: string, signal: AbortSignal, request: Request, variant: boolean): Promise<Session> {
  signal.throwIfAborted();
  if (!product)
    await exclusive(async () => {
      signal.throwIfAborted();
      await ensure(scope);
    });
  // A pair can miss both caches after an idle close or a project switch.
  // Share one browser launch for this exclusive turn, including any failure.
  let page: Page = 'current';
  let opening: ReturnType<typeof ensure> | undefined;
  const browser = () => (opening ??= ensure(scope));
  const setup = JSON.stringify([product, process.arch, DRAWN_WITH, digest(fonts), digest(driver), scope]);
  return {
    setup,
    variant,
    images,
    signal,
    exclusive: (task) =>
      exclusive(
        async (reserved) => {
          page = reserved;
          // A cancellation in the queue has not touched the current browser.
          signal.throwIfAborted();
          try {
            return await task();
          } catch (error) {
            await recover(error, scope, reserved);
            throw error;
          } finally {
            opening = undefined;
          }
        },
        scope,
        request,
      ),
    browser: {
      async read(data, method, ...args) {
        signal.throwIfAborted();
        const instance = await browser();
        const target = page === 'secondary' ? await instance.secondary() : instance.current;
        return target.read(data, method, ...args);
      },
      inspect(method, ...args) {
        signal.throwIfAborted();
        return browser()
          .then((b) => (page === 'secondary' ? b.secondary() : b.current))
          .then((target) => target.inspect(method, ...args));
      },
      async draw(side, payload, size, only) {
        const instance = await browser();
        signal.throwIfAborted();
        if (page === 'both') return instance.draw(side, payload, size, only);
        const target = page === 'secondary' ? await instance.secondary() : instance.current;
        return target.draw(side, payload, size, only);
      },
      async focus(anchor) {
        signal.throwIfAborted();
        const instance = await browser();
        const target = page === 'secondary' ? await instance.secondary() : instance.current;
        return target.focus(anchor);
      },
      async capture(side) {
        signal.throwIfAborted();
        const instance = await browser();
        if (page === 'both') return instance.capture(side);
        const target = page === 'secondary' ? await instance.secondary() : instance.current;
        return target.capture();
      },
    },
  };
}

/** What the log calls a job, and how short one it leaves out: previews and single checks are many. */
function aboutOf([kind, version, query, project]: unknown[]) {
  const asked = (query ?? {}) as { kind?: string; screen?: string };
  if (kind === 'sweep') return { about: { kind: 'checks', project, version }, quiet: 1000 };
  if (kind === 'preview') return { about: { kind, project, version, screen: asked.screen }, quiet: 2000 };
  if (kind === 'list') return { about: { kind, project, version }, quiet: 0 };
  if (kind === 'analysis') {
    const quiet = asked.kind === 'break' ? 0 : 2000;
    return { about: { kind: asked.kind, project, version, screen: asked.screen }, quiet };
  }
  // A comparison comes with the files of both versions.
  const id = (files: unknown) => (files as { version?: { id?: string } }).version?.id;
  return { about: { kind: 'comparison', project, version: id(version), against: id(kind) }, quiet: 1000 };
}

function pageFor([kind, , query]: unknown[]): Request {
  const operation = (query as { kind?: unknown } | null)?.kind;
  if (kind === 'preview' || (kind === 'analysis' && operation === 'coverage')) return 'either';
  if (kind === 'analysis') return operation === 'break' ? 'secondary' : 'current';
  return kind === 'sweep' || kind === 'list' ? 'current' : 'both';
}

/** Someone waits for these, and the backend gives a silent worker up sooner than a wait for a page can
    take. A page held longer than any job may be quiet is stuck, not busy: then nothing is said. */
function sayAtWork(wire: Channel, kind: unknown) {
  if (kind !== 'list' && kind !== 'analysis') return () => undefined;
  const timer = setInterval(() => {
    if ([...running.values()].every((since) => Date.now() - since < QUIET_MS)) wire.beat();
  }, 15_000);
  return () => clearInterval(timer);
}

let comparing = Promise.resolve();
let serving = false;
async function run(socket: Socket) {
  const stop = new AbortController();
  socket.once('close', () => stop.abort());
  const wire = channel(socket);
  const job = await wire.read();
  if (!Array.isArray(job) || typeof job[3] !== 'string' || job[3].length > 200) throw new Error('Invalid project');
  const scope = digest(job[3]);
  const page = pageFor(job);
  const open = (target: Request = page) =>
    openSession(scope, stop.signal, target, job[0] === 'analysis' && job[4] != null);
  // A comparison or a sweep may be long between messages. The backend gives the others up sooner.
  socket.setTimeout(QUIET_MS);
  const { about, quiet } = aboutOf(job);
  const done = sayAtWork(wire, job[0]);
  try {
    await metered(about, { quiet, signal: stop.signal }, () => serve(wire, open, job, stop.signal));
  } finally {
    done();
  }
}
async function serve(wire: Channel, open: (page?: Page) => Promise<Session>, job: unknown[], signal: AbortSignal) {
  if (job[0] === 'sweep') return sweep(wire, open, job);
  if (job[0] === 'analysis') return analysis(wire, open, job);
  if (job[0] === 'list') return list(wire, open, job);
  if (job[0] === 'preview') {
    if (job[4] === 'cached') return preview(wire, open, job);
    if (serving) throw new Error('Busy');
    serving = true;
    try {
      await preview(wire, open, job);
    } finally {
      serving = false;
    }
    return;
  }
  // A save replaces a running comparison: the next waits while the old one lets go of its pages.
  const task = comparing.then(async () => {
    signal.throwIfAborted();
    try {
      await compare(wire, open, job);
    } finally {
      // Discard both sides before accepting a different version pair.
      await exclusive(() => timed('browser', close));
    }
  });
  comparing = task.catch(() => undefined);
  await task;
}
try {
  unlinkSync(socketPath);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

createServer((socket) => {
  void run(socket)
    .catch((error: unknown) => console.error('Render interrupted', error instanceof Error ? error.name : 'unknown'))
    .finally(() => {
      socket.end();
    });
}).listen(socketPath);
