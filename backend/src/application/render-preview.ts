import { openManifest } from './design.js';
import { createConnection } from 'node:net';
import { checkDesignPreviewMarks, type DesignPreviewRequest } from '@beetle-design/contracts';
import { channel, type Channel } from '@beetle-design/contracts/render';
import { readManifest, type Place, type WorkspaceDeps } from './direction-files.js';

type Target = Place & { version: string; query: DesignPreviewRequest };

async function render(deps: WorkspaceDeps, target: Target, signal: AbortSignal, cached: boolean) {
  signal.throwIfAborted();
  const manifest = await readManifest(deps, target, target.version);
  if (!manifest.ok) return manifest;
  signal.throwIfAborted();
  // Finish the one in-flight capture even on disconnect. The next request can
  // then use its pixels and never races the worker's busy flag.
  const socket = createConnection({
    path: process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock',
  });
  const wire = channel(socket);
  try {
    await wire.send(['preview', manifest.value.version.id, target.query, target.project, cached ? 'cached' : null]);
    let data = await wire.read();
    if (cached && data === 'miss') return;
    if (data === 'files' && !cached) {
      await wire.send(await openManifest(deps, manifest.value));
      data = await wire.read();
    }
    return await reply(wire, data, !!target.query.element);
  } finally {
    socket.destroy();
  }
}

async function reply(wire: Channel, data: unknown, marked: boolean) {
  if (data === 'missing')
    return { ok: false as const, failure: { status: 404, error: 'preview_missing', message: 'No such drawing.' } };
  const marks = marked ? checkDesignPreviewMarks(data) : undefined;
  if (marks && !marks.ok) throw new Error('Invalid marks');
  if (marks) data = await wire.read();
  return { ok: true as const, value: readPicture(data), marks: marks?.value };
}

// Separate short cache reads from the one full capture. Only queue addresses.
// Every attempt resolves the authorized manifest, including after a queue wait.
function lane() {
  let tail = Promise.resolve();
  return function schedule<T>(task: () => Promise<T>) {
    const next = tail.then(task);
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };
}
function queue(concurrency: number, limit: number) {
  const lanes = Array.from({ length: concurrency }, lane);
  let cursor = 0,
    waiting = 0;
  return async function schedule<T>(task: () => Promise<T>) {
    if (waiting >= limit) throw new Error('Preview queue full');
    waiting++;
    try {
      return await lanes[cursor++ % concurrency]!(task);
    } finally {
      waiting--;
    }
  };
}

// A long capture must never consume a cache-read slot.
const read = queue(6, 128);
const capture = queue(1, 32);
export async function renderPreview(deps: WorkspaceDeps, target: Target, signal: AbortSignal) {
  const hit = await read(() => render(deps, target, signal, true));
  if (hit) return hit;
  const result = await capture(() => render(deps, target, signal, false));
  if (!result) throw new Error('Missing preview response');
  return result;
}

/** What a picture is: a small one is a WebP, any other a PNG. */
function typeOf(picture: Buffer) {
  if (picture.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (picture.toString('latin1', 0, 4) === 'RIFF' && picture.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
}

function readPicture(data: unknown) {
  if (typeof data !== 'string' || data.length > 28 * 1024 * 1024) throw new Error('Invalid preview');
  const picture = Buffer.from(data, 'base64');
  const type = typeOf(picture);
  if (!type) throw new Error('Invalid picture');
  return { picture, type };
}
