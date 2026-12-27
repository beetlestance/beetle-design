import { sweep } from './sweep.js';
import { analysis } from './analysis.js';
import { preview } from './preview.js';
import type { Session } from './surface.js';
import { createServer, type Socket } from 'node:net';
import { readFileSync, unlinkSync } from 'node:fs';
import { channel, QUIET_MS } from '@beetle-design/contracts/render';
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
function exclusive<T>(task: () => Promise<T> | T) {
  const next = tail.then(task);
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
    await close();
    const browser = await chrome(driver, new AbortController().signal);
    if (product && product !== browser.product) {
      await browser.close();
      throw new Error('Renderer changed. Restart worker.');
    }
    active = { scope, browser };
    product = browser.product;
  }
  return active.browser;
}
async function openSession(scope: string, signal: AbortSignal): Promise<Session> {
  signal.throwIfAborted();
  if (!product)
    await exclusive(async () => {
      await ensure(scope);
      clearTimeout(idle);
      idle = setTimeout(close, 10000);
    });
  const setup = JSON.stringify([product, process.arch, digest(fonts), digest(driver), scope]);
  return {
    setup,
    images,
    signal,
    exclusive: (task) =>
      exclusive(async () => {
        clearTimeout(idle);
        try {
          signal.throwIfAborted();
          return await task();
        } catch (error) {
          await close();
          throw error;
        } finally {
          idle = setTimeout(close, 10000);
        }
      }),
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

let comparing = Promise.resolve(),
  serving = false;
async function run(socket: Socket) {
  const stop = new AbortController();
  socket.once('close', () => stop.abort());
  const wire = channel(socket);
  const job = await wire.read();
  if (!Array.isArray(job) || typeof job[3] !== 'string' || job[3].length > 200) throw new Error('Invalid project');
  const scope = digest(job[3]);
  const open = () => openSession(scope, stop.signal);
  // A comparison or a sweep may be long between messages. The backend gives the others up sooner.
  socket.setTimeout(QUIET_MS);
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
    stop.signal.throwIfAborted();
    try {
      await compare(wire, open, job);
    } finally {
      // Discard both sides before accepting a different version pair.
      await exclusive(close);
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
