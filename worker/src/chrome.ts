import { ANSWER_MS, type Driver } from '../../web/renderer.js';
import { checkDesignPreviewMarks } from '@beetle-design/contracts';
import { clocked, count, spent, timed } from './meter.js';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';

/** The browser itself did not answer: none of its pages can be trusted. */
export class BrowserFailed extends Error {}

const SHARED = ['css', 'components', 'schema', 'tokens'] as const;
const isShared = (key: string) => SHARED.some((name) => name === key);
/** The parts of a payload a page keeps from one drawing of a side to the next. */
const sharedOf = (payload: object) => SHARED.map((name): unknown => Reflect.get(payload, name));
type Reply = { id: number; error?: unknown; result: Record<string, unknown> };
type Size = { width: number; height: number };
const field = (value: unknown) => {
  if (typeof value !== 'string') throw new Error('Invalid browser reply');
  return value;
};

// All pages use the same pipe. Replies may arrive in either order.
function pipe(input: Writable, output: Readable) {
  let id = 0;
  const pending = new Map<number, (r?: Reply) => void>();
  let buffer = '';
  const stop = () => {
    for (const finish of pending.values()) finish();
    output.destroy();
  };
  input.on('error', stop);
  output.on('error', stop).on('close', stop);
  output.setEncoding('utf8').on('data', (part: string) => {
    buffer += part;
    if (buffer.length > 48 * 1024 * 1024) return stop();
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      try {
        const reply = JSON.parse(line) as Reply;
        pending.get(reply.id)?.(reply);
      } catch {
        stop();
      }
    }
  });
  return (method: string, params: object = {}, sessionId?: string, checking = false) =>
    new Promise<Reply['result']>((resolve, reject) => {
      const request = ++id;
      // Give Checks the same deadline as the frame. Other operations keep
      // their shorter limit, including navigation and comparison draws.
      const timer = setTimeout(
        () => {
          count(checking ? 'checkTimeouts' : 'browserTimeouts');
          if (checking) {
            pending.delete(request);
            reject(new DrawingFailed('Check timed out'));
          } else finish();
        },
        checking ? ANSWER_MS : 25_000,
      );
      const finish = (reply?: Reply) => {
        clearTimeout(timer);
        pending.delete(request);
        if (!reply || reply.error) reject(new BrowserFailed('Browser failed at ' + method));
        else resolve(reply.result);
      };
      if (output.destroyed || input.destroyed) return finish();
      pending.set(request, finish);
      input.write(JSON.stringify({ id: request, method, params, sessionId }) + '\0');
    });
}
/** What decides how a page is drawn, part of every drawing's key. Without hinting letters keep their own
    widths, as in a browser on macOS or Windows; with it Linux rounds each to whole pixels, so lines are
    wider and may wrap elsewhere. */
export const DRAWN_WITH = ['--font-render-hinting=none', '--hide-scrollbars'];
function launch(signal: AbortSignal) {
  signal.throwIfAborted();
  const dir = mkdtempSync(join(tmpdir(), 'render-'));
  const child = spawn(
    process.env.CHROME ?? '/usr/lib/chromium/chromium-headless-shell',
    [
      '--headless',
      // The profile is discarded after this job.
      '--disable-gpu-shader-disk-cache',
      // A page reads a whole version, and holds two while it compares them.
      '--js-flags=--max-old-space-size=192',
      ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
      '--remote-debugging-pipe',
      '--disable-background-networking',
      '--no-first-run',
      '--no-default-browser-check',
      ...DRAWN_WITH,
      '--disable-extensions',
      '--disable-dev-shm-usage',
      '--user-data-dir=' + dir,
      'about:blank',
    ],
    {
      stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'],
      env: { HOME: dir, LANG: 'C.UTF-8', PATH: '/usr/bin:/bin' },
    },
  );
  const closed = new Promise<void>((resolve) => {
    child.once('close', () => {
      signal.removeEventListener('abort', stop);
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
      resolve();
    });
  });
  // Chromium ends its own processes when asked. One that cannot answer is killed.
  const close = () => {
    const input = child.stdio[3] as Writable;
    if (child.exitCode !== null || child.signalCode !== null) return closed;
    if (input.destroyed) child.kill('SIGKILL');
    else input.write(JSON.stringify({ id: 0, method: 'Browser.close' }) + '\0');
    const timer = setTimeout(() => child.kill('SIGKILL'), 2000);
    return closed.finally(() => clearTimeout(timer));
  };
  const stop = () => void close();
  child.on('error', () => child.kill('SIGKILL'));
  signal.addEventListener('abort', stop, { once: true });
  return { child, close };
}
/** The page itself failed to draw: the browser is well, and other states can still be drawn. */
export class DrawingFailed extends Error {}
function driverCall(send: ReturnType<typeof pipe>, session: string, objectId: string) {
  return async (functionDeclaration: string, args: unknown[], checking = false) => {
    const result = await send(
      'Runtime.callFunctionOn',
      {
        objectId,
        functionDeclaration,
        arguments: args.map((value) => ({ value })),
        awaitPromise: true,
        returnByValue: true,
      },
      session,
      checking,
    );
    if (result.exceptionDetails) throw new DrawingFailed('Renderer operation failed');
    return (result.result as { value: unknown }).value;
  };
}

/** What the page says of its own time. */
function spentOn(stage: string, took: Record<string, number> = {}) {
  for (const [name, ms] of Object.entries(took)) spent(`${stage}.${name}`, ms);
}
const STAGES: Partial<Record<keyof typeof Driver, string>> = {
  check: 'check',
  look: 'look',
  rects: 'look',
  explain: 'look',
};
/** The rest read the version's own files: its stamps, its opening targets, its content. */
const stageOf = (method: keyof typeof Driver) => STAGES[method] ?? 'inputs';
type Drawn = { took: Record<string, number>; answer: unknown; load: number; read: number };

function operations(call: ReturnType<typeof driverCall>) {
  let last: object | undefined;
  async function inspect<K extends keyof typeof Driver>(
    method: K,
    ...args: Parameters<(typeof Driver)[K]>
  ): Promise<Awaited<ReturnType<(typeof Driver)[K]>>> {
    if (method === 'select' && last === args[0]) return undefined as Awaited<ReturnType<(typeof Driver)[K]>>;
    const result = await timed(stageOf(method), () =>
      call(
        'function(method,args){return this[method](...JSON.parse(args))}',
        [method, JSON.stringify(args)],
        // A version's whole list is read in one go, which takes as long as a check may.
        method === 'check' || method === 'listChecks',
      ),
    );
    if (method === 'check') spentOn('check', (result as { took?: Record<string, number> }).took);
    if (method === 'select') last = args[0] as object;
    return result as Awaited<ReturnType<(typeof Driver)[K]>>;
  }

  async function read<K extends 'stamp' | 'coverage' | 'content' | 'boards'>(
    data: Parameters<typeof Driver.select>[0],
    method: K,
    ...args: Parameters<(typeof Driver)[K]>
  ) {
    await inspect('select', data);
    return inspect(method, ...args);
  }
  return { inspect, read };
}
async function initialise(send: ReturnType<typeof pipe>, session: string, driver: string) {
  const evaluate = async (expression: string) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, session);
    if (r.exceptionDetails) throw new Error('Incomplete drawing');
    return (r.result as { value: unknown }).value;
  };
  await send('Page.navigate', { url: 'data:text/html,<!doctype html><body>' }, session);
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate("location.protocol==='data:' && !!document.body")) break;
    if (attempt === 99) throw new Error('Driver page unavailable');
    await new Promise((done) => setTimeout(done, 10));
  }
  const target = await send('Runtime.evaluate', { expression: driver + '\n;beetleDesignFrame' }, session);
  if (target.exceptionDetails) throw new Error('Driver failed to start');
  const objectId = field((target.result as { objectId: unknown }).objectId);
  const call = driverCall(send, session, objectId);
  return call;
}
async function page(send: ReturnType<typeof pipe>, driver: string) {
  const browserContextId = field((await send('Target.createBrowserContext')).browserContextId);
  const targetId = field((await send('Target.createTarget', { url: 'about:blank', browserContextId })).targetId);
  const session = field((await send('Target.attachToTarget', { targetId, flatten: true })).sessionId);
  const call = await initialise(send, session, driver);
  const sent = new Map<string, unknown[]>();
  let size = '';
  let frames = 0;
  async function resize(width: number, height: number) {
    if (size === width + 'x' + height) return;
    const metrics = { width, height, deviceScaleFactor: 1, mobile: false };
    await timed('resize', () => send('Emulation.setDeviceMetricsOverride', metrics, session));
    size = width + 'x' + height;
  }
  return {
    ...operations(call),
    dispose: () => send('Target.disposeBrowserContext', { browserContextId }),
    async draw(side: string, payload: object, { width, height }: Size, loadOnly = false) {
      if (width * height > 8000000) throw new Error('Viewport too large');
      await resize(width, height);
      // Detached documents and native DOM allocations can outgrow the
      // worker budget before V8 sees pressure on its own heap.
      if (++frames % 12 === 0) await timed('garbage', () => send('HeapProfiler.collectGarbage', {}, session));
      // Keep the function source fixed. Re-evaluating megabytes of new source
      // per drawing retains compiled scripts for the lifetime of the page.
      // The components' own pages have the design's components, and content of their own.
      const parts = sharedOf(payload);
      const args = sent.get(side)?.every((part, i) => part === parts[i])
        ? Object.fromEntries(Object.entries(payload).filter(([key]) => !isShared(key)))
        : payload;
      const body = clocked('payload', () => JSON.stringify(args));
      count('payloadKiB', Math.round(body.length / 1024));
      const draw = 'function(side,json,size,only){return this.draw(side,JSON.parse(json),size,only)}';
      const drawn = (await timed('draw', () => call(draw, [side, body, { width, height }, loadOnly]))) as Drawn;
      const { answer: result, load, read } = drawn;
      spentOn('draw.load', drawn.took);
      spentOn('draw', loadOnly ? { load } : { load, fingerprint: read });
      sent.set(side, parts);
      if (loadOnly) {
        return result === null ? '' : field(result);
      }
      const hash = field(result);
      if (!/^[a-f0-9]{28}:[a-f0-9]{28}$/.test(hash)) throw new Error('Missing fingerprint');
      return hash;
    },
    async focus(anchor: { file: string; id: string; row?: number }) {
      const marks = checkDesignPreviewMarks(await call('function(anchor){return this.focus(anchor)}', [anchor]));
      if (!marks.ok) throw new Error('Invalid preview marks');
      return marks.value;
    },
    async styles(size: Size) {
      const read = 'function(size){return this.styles(size)}';
      const hash = field(await timed('styles', () => call(read, [size])));
      if (!/^[a-f0-9]{28}$/.test(hash)) throw new Error('Missing styles');
      return hash;
    },
    // Read the composited frame before the next draw replaces it.
    async capture() {
      const how = { format: 'png', optimizeForSpeed: true, fromSurface: true, captureBeyondViewport: false };
      const image = await timed('capture', () => send('Page.captureScreenshot', how, session));
      return Buffer.from(field(image.data), 'base64');
    },
  };
}

export async function chrome(driver: string, signal: AbortSignal) {
  const { child, close } = launch(signal);
  try {
    const send = pipe(child.stdio[3] as Writable, child.stdio[4] as Readable);
    const product = field((await send('Browser.getVersion')).product);
    // Opened when first asked for: each has a process of its own.
    const opened = new Map<number, ReturnType<typeof page>>();
    return {
      product,
      close,
      page(number: number) {
        const found = opened.get(number) ?? page(send, driver);
        opened.set(number, found);
        return found;
      },
      async discard(number: number) {
        const found = opened.get(number);
        opened.delete(number);
        await (await found)?.dispose();
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
export type Browser = Awaited<ReturnType<typeof chrome>>;
export type BrowserPage = Awaited<ReturnType<typeof page>>;
