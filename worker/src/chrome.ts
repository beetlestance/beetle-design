import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';

type Reply = { id: number; error?: unknown; result: Record<string, unknown> };
type Size = { width: number; height: number };
const field = (value: unknown) => {
  if (typeof value !== 'string') throw new Error('Invalid browser reply');
  return value;
};

// A single request at a time over inherited pipes. No debugging port or application origin.
function pipe(input: Writable, output: Readable) {
  let id = 0;
  let waiting: ((r?: Reply) => void) | undefined;
  let buffer = '';
  const stop = () => {
    waiting?.();
    output.destroy();
  };
  input.on('error', stop);
  output.on('error', stop).on('close', () => waiting?.());
  output.setEncoding('utf8').on('data', (part: string) => {
    buffer += part;
    if (buffer.length > 48 * 1024 * 1024) return stop();
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      try {
        const reply = JSON.parse(line) as Reply;
        if (reply.id === id) waiting?.(reply);
      } catch {
        stop();
      }
    }
  });
  return (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Reply['result']>((resolve, reject) => {
      const timer = setTimeout(() => waiting?.(), 25000);
      waiting = (reply) => {
        clearTimeout(timer);
        waiting = undefined;
        if (!reply || reply.error) reject(new Error('Browser failed at ' + method));
        else resolve(reply.result);
      };
      if (output.destroyed || input.destroyed) return waiting();
      input.write(JSON.stringify({ id: ++id, method, params, sessionId }) + '\0');
    });
}
function launch(signal: AbortSignal) {
  signal.throwIfAborted();
  const dir = mkdtempSync(join(tmpdir(), 'render-'));
  const child = spawn(
    process.env.CHROME ?? '/usr/bin/chromium',
    [
      '--headless',
      ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
      '--remote-debugging-pipe',
      '--disable-background-networking',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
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
  const close = () => {
    child.kill('SIGKILL');
  };
  child.on('error', close);
  signal.addEventListener('abort', close, { once: true });
  child.once('close', () => {
    signal.removeEventListener('abort', close);
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  return { child, close };
}
export async function chrome(driver: string, signal: AbortSignal) {
  const { child, close } = launch(signal);
  try {
    const send = pipe(child.stdio[3] as Writable, child.stdio[4] as Readable);
    const product = field((await send('Browser.getVersion')).product);
    const targetId = field((await send('Target.createTarget', { url: 'about:blank' })).targetId);
    const session = field((await send('Target.attachToTarget', { targetId, flatten: true })).sessionId);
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
    await evaluate(driver);
    let size = '';
    return {
      product,
      close,
      async draw(payload: object, { width, height }: Size) {
        if (width * height > 8000000) throw new Error('Viewport too large');
        if (size !== width + 'x' + height) {
          await send(
            'Emulation.setDeviceMetricsOverride',
            { width, height, deviceScaleFactor: 1, mobile: false },
            session,
          );
          size = width + 'x' + height;
        }
        const hash = field(
          await evaluate(
            'beetleDesignFrame.draw(JSON.parse(' +
              JSON.stringify(JSON.stringify(payload)) +
              '),' +
              JSON.stringify({ width, height }) +
              ')',
          ),
        );
        if (!/^[a-f0-9]{28}:[a-f0-9]{28}:(yes|no)$/.test(hash)) throw new Error('Missing fingerprint');
        const image = await send(
          'Page.captureScreenshot',
          { format: 'png', fromSurface: true, captureBeyondViewport: false },
          session,
        );
        return { hash, png: Buffer.from(field(image.data), 'base64') };
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
