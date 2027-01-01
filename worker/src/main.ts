import { sweep } from './sweep.js';
import { analysis } from './analysis.js';
import { preview } from './preview.js';
import type { Open, Session } from './surface.js';
import { createServer, type Socket } from 'node:net';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { channel, QUIET_MS, type Channel } from '@beetle-design/contracts/render';
import { metered } from './meter.js';
import { DRAWN_WITH, chrome, type BrowserPage } from './chrome.js';
import { archive } from './images.js';
import { digest } from './digest.js';
import { pages } from './pages.js';
import type { Want } from './turns.js';
import { compare } from './compare.js';
import { list } from './list.js';
import { noteOpen } from './open-screens.js';

const socketPath = process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock';
const driver = readFileSync(new URL('./driver.js', import.meta.url), 'utf8');
// The frame alone decides what is drawn and found; the page around it also puts lists together.
const drawnBy = driver.slice(driver.lastIndexOf('beetleDesignFrame.start('));
const fonts = readFileSync(process.env.FONT_MANIFEST ?? '/app/fonts.sha256', 'utf8');
process.umask(0o077);
const images = archive(process.env.RENDER_CACHE ?? '/cache/render.sqlite');
// The immutable image records its bundled Headless Shell at build time.
// A custom browser still has to identify itself through the debugging pipe.
const manifest = '/app/chromium.product';
let product =
  process.env.CHROME === undefined && existsSync(manifest) ? readFileSync(manifest, 'utf8').trim() : undefined;
const browsers = pages(async () => {
  const browser = await chrome(driver, new AbortController().signal);
  if (product && product !== browser.product) {
    await browser.close();
    throw new Error('Renderer changed. Restart worker.');
  }
  product = browser.product;
  return browser;
});

async function openSession(scope: string, signal: AbortSignal, want: Want, variant: boolean): Promise<Session> {
  signal.throwIfAborted();
  if (!product)
    await browsers.turn(scope, want, async () => {
      signal.throwIfAborted();
      await browsers.browserFor(scope);
    });
  // A page can miss after an idle close or a project switch. Share one
  // launch for this turn, including any failure.
  let number = 0;
  // One turn at a time: what the task draws and reads is on the page of its own turn.
  let before: Promise<unknown> = Promise.resolve();
  let opening: Promise<BrowserPage> | undefined;
  const page = async () => {
    const found = await (opening ??= browsers.browserFor(scope).then((browser) => browser.page(number)));
    signal.throwIfAborted();
    return found;
  };
  const setup = JSON.stringify([product, process.arch, DRAWN_WITH, digest(fonts), digest(drawnBy), scope]);
  return {
    setup,
    variant,
    images,
    signal,
    exclusive(task) {
      const turn = () =>
        browsers.turn(scope, want, async (reserved) => {
          // A cancellation in the queue has not touched the browser.
          signal.throwIfAborted();
          number = reserved;
          opening = undefined;
          try {
            return await task();
          } catch (error) {
            if (opening) await browsers.recover(error, scope, reserved);
            throw error;
          }
        });
      const mine = before.then(turn);
      before = mine.catch(() => undefined);
      return mine;
    },
    browser: {
      read: (data, method, ...args) => page().then((target) => target.read(data, method, ...args)),
      inspect: (method, ...args) => page().then((target) => target.inspect(method, ...args)),
      draw: async (...args) => (await page()).draw(...args),
      focus: async (anchor) => (await page()).focus(anchor),
      capture: async () => (await page()).capture(),
      styles: async (size) => (await page()).styles(size),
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

function wantOf([kind, , query]: unknown[]): Want {
  const operation = (query as { kind?: unknown } | null)?.kind;
  if (kind === 'list') return 'first';
  if (kind === 'preview' || (kind === 'analysis' && operation !== 'break')) return 'soon';
  return 'work';
}

/** Someone waits for these, and the backend gives a silent worker up sooner than a wait for a page can
    take. Once a page is stuck nothing is said. */
function sayAtWork(wire: Channel, kind: unknown) {
  if (kind !== 'list' && kind !== 'analysis') return () => undefined;
  const timer = setInterval(() => {
    if (browsers.atWork()) wire.beat();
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
  const want = wantOf(job);
  const { screen } = (job[2] ?? {}) as { screen?: unknown };
  if (job[0] === 'analysis' && typeof screen === 'string') noteOpen(job[3], screen);
  const open: Open = (other = want) => openSession(scope, stop.signal, other, job[0] === 'analysis' && job[4] != null);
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
async function serve(wire: Channel, open: Open, job: unknown[], signal: AbortSignal) {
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
    await compare(wire, open, job);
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
