import { createServer, type Socket } from 'node:net';
import { readFileSync, unlinkSync } from 'node:fs';
import { channel } from '@beetle-design/contracts/render';
import { chrome } from './chrome.js';
import { archive, digest } from './images.js';
import { compare } from './compare.js';

const socketPath = process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock';
const driver = readFileSync(new URL('./driver.js', import.meta.url), 'utf8');
const fonts = readFileSync(process.env.FONT_MANIFEST ?? '/app/fonts.sha256', 'utf8');
process.umask(0o077);
const images = archive(process.env.RENDER_CACHE ?? '/cache/render.sqlite');
async function run(socket: Socket) {
  const stop = new AbortController();
  socket.once('close', () => stop.abort());
  const wire = channel(socket);
  const job = await wire.read();
  if (!Array.isArray(job) || typeof job[3] !== 'string' || job[3].length > 200) throw new Error('Invalid project');
  const scope = digest(job[3]);
  let active: Awaited<ReturnType<typeof chrome>> | undefined;
  const open = async () => {
    stop.signal.throwIfAborted();
    const browser = (active = await chrome(driver, stop.signal));
    const setup = JSON.stringify([browser.product, process.arch, digest(fonts), digest(driver), scope]);
    return { browser, setup, images, signal: stop.signal };
  };
  try {
    await compare(wire, open, job);
  } finally {
    active?.close();
  }
}
try {
  unlinkSync(socketPath);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
let busy = false;
createServer((socket) => {
  if (busy) return socket.destroy();
  busy = true;
  void run(socket)
    .catch((error: unknown) => console.error('Comparison interrupted', error instanceof Error ? error.name : 'unknown'))
    .finally(() => {
      busy = false;
      socket.end();
    });
}).listen(socketPath);
