import { sweep } from './sweep.js';
import { analysis } from './analysis.js';
import { preview } from './preview.js';
import type { Session } from './surface.js';
import { createServer, type Socket } from 'node:net';
import { readFileSync, unlinkSync } from 'node:fs';
import { channel, QUIET_MS, type Channel } from '@beetle-design/contracts/render';
import { count, metered, spent, timed } from './meter.js';
import { chrome } from './chrome.js';
import { archive, digest } from './images.js';
import { compare } from './compare.js';

const socketPath = process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock';
const driver = readFileSync(new URL('./driver.js', import.meta.url), 'utf8');
const fonts = readFileSync(process.env.FONT_MANIFEST ?? '/app/fonts.sha256', 'utf8');
process.umask(0o077);
const images = archive(process.env.RENDER_CACHE ?? '/cache/render.sqlite');
// A preview can enter between comparisons, never between a draw and its capture.
let tail = Promise.resolve();
const waiting = new Set<AbortSignal>();
function exclusive<T>(task: () => Promise<T> | T, request?: AbortSignal) {
  if (request) waiting.add(request);
  const asked = performance.now();
  const next = tail.then(() => {
    if (request) waiting.delete(request);
    // Another job had the browser meanwhile.
    spent('waiting', performance.now() - asked);
    return task();
  });
  tail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
let product: string | undefined;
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
  }
  return active.browser;
}
async function openSession(scope: string, signal: AbortSignal, foreground: boolean): Promise<Session> {
  signal.throwIfAborted();
  const request = foreground ? signal : undefined;
  if (!product)
    await exclusive(async () => {
      signal.throwIfAborted();
      await ensure(scope);
      clearTimeout(idle);
      idle = setTimeout(close, 10000);
    }, request);
  const setup = JSON.stringify([product, process.arch, digest(fonts), digest(driver), scope]);
  return {
    setup,
    images,
    signal,
    requested: () => [...waiting].some((s) => !s.aborted),
    exclusive: (task) =>
      exclusive(async () => {
        // A cancellation in the queue has not touched the current browser.
        signal.throwIfAborted();
        clearTimeout(idle);
        try {
          return await task();
        } catch (error) {
          await close();
          throw error;
        } finally {
          idle = setTimeout(close, 10000);
        }
      }, request),
    browser: {
      inspect(method, ...args) {
        signal.throwIfAborted();
        return ensure(scope).then((b) => b.inspect(method, ...args));
      },
      async draw(side, payload, size, only) {
        const browser = await ensure(scope);
        signal.throwIfAborted();
        return browser.draw(side, payload, size, only);
      },
      async focus(anchor) {
        signal.throwIfAborted();
        return (await ensure(scope)).focus(anchor);
      },
      async capture() {
        signal.throwIfAborted();
        return (await ensure(scope)).capture();
      },
    },
  };
}

/** What the log calls a job, and how short one it leaves out: previews and single checks are many. */
function aboutOf([kind, version, query, project]: unknown[]) {
  const asked = (query ?? {}) as { kind?: string; screen?: string };
  if (kind === 'sweep') return { about: { kind: 'checks', project, version }, quiet: 1000 };
  if (kind === 'preview') return { about: { kind, project, version, screen: asked.screen }, quiet: 2000 };
  if (kind === 'analysis') {
    const quiet = asked.kind === 'break' ? 0 : 2000;
    return { about: { kind: asked.kind, project, version, screen: asked.screen }, quiet };
  }
  // A comparison comes with the files of both versions.
  const id = (files: unknown) => (files as { version?: { id?: string } }).version?.id;
  return { about: { kind: 'comparison', project, version: id(version), against: id(kind) }, quiet: 1000 };
}

let comparing = Promise.resolve(),
  serving = false;
async function run(socket: Socket) {
  const stop = new AbortController();
  socket.once('close', () => stop.abort());
  const wire = channel(socket);
  const job = await wire.read();
  if (!Array.isArray(job) || typeof job[3] !== 'string' || job[3].length > 200) throw new Error('Invalid project');
  const scope = digest(job[3]);
  const open = () => openSession(scope, stop.signal, job[0] === 'preview' || job[0] === 'analysis');
  // A comparison or a sweep may be long between messages. The backend gives the others up sooner.
  socket.setTimeout(QUIET_MS);
  const { about, quiet } = aboutOf(job);
  await metered(about, { quiet, signal: stop.signal }, () => serve(wire, open, job, stop.signal));
}
async function serve(wire: Channel, open: () => Promise<Session>, job: unknown[], signal: AbortSignal) {
  if (job[0] === 'sweep') return sweep(wire, open, job);
  if (job[0] === 'analysis') return analysis(wire, open, job);
  if (job[0] === 'preview') {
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
