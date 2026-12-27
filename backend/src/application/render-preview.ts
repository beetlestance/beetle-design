import { openManifest } from './design.js';
import { createConnection } from 'node:net';
import { checkDesignPreviewMarks, type DesignPreviewRequest } from '@beetle-design/contracts';
import { channel } from '@beetle-design/contracts/render';
import { readManifest, type Place, type WorkspaceDeps } from './direction-files.js';

type Target = Place & { version: string; query: DesignPreviewRequest };
const signature = Buffer.from('89504e470d0a1a0a', 'hex');

async function render(deps: WorkspaceDeps, target: Target, signal: AbortSignal) {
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
    await wire.send(['preview', manifest.value.version.id, target.query, target.project]);
    let data = await wire.read();
    if (data === 'files') {
      await wire.send(await openManifest(deps, manifest.value));
      data = await wire.read();
    }
    if (data === 'missing')
      return { ok: false as const, failure: { status: 404, error: 'preview_missing', message: 'No such drawing.' } };
    const marks = target.query.element ? checkDesignPreviewMarks(data) : undefined;
    if (marks && !marks.ok) throw new Error('Invalid marks');
    if (marks) data = await wire.read();
    return { ok: true as const, value: readPng(data), marks: marks?.value };
  } finally {
    socket.destroy();
  }
}

// Queue addresses only. Scrolling away cancels a pending request before reading its files.
let waiting = 0;
let next = Promise.resolve();
export async function renderPreview(deps: WorkspaceDeps, target: Target, signal: AbortSignal) {
  if (waiting >= 32) throw new Error('Preview queue full');
  waiting++;
  const answer = next.then(() => render(deps, target, signal));
  next = answer.then(
    () => undefined,
    () => undefined,
  );
  try {
    return await answer;
  } finally {
    waiting--;
  }
}

function readPng(data: unknown) {
  if (typeof data !== 'string' || data.length > 28 * 1024 * 1024) throw new Error('Invalid preview');
  const png = Buffer.from(data, 'base64');
  if (!png.subarray(0, 8).equals(signature)) throw new Error('Invalid PNG');
  return png;
}
