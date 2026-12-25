/* Sends a bundle folder (manifest.json and the images it names) through the upload steps: only the
   files the installation does not have yet, small ones together (decision 018). */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { encodeBatch, inFlight, planSends, sendWidth, type BatchLimits } from '@beetle-design/contracts';
import { Failure } from './failure.js';
import { send, sendJson } from './http.js';
import type { Settings } from './settings.js';

interface LocalFile {
  path: string;
  size: number;
  sha256: string;
}

interface Started {
  id: string;
  missing: string[];
  chunkSize: number;
  batch?: BatchLimits;
}

async function hashOf(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const part of createReadStream(file)) hash.update(part as Buffer);
  return hash.digest('hex');
}

async function filesIn(folder: string): Promise<LocalFile[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && !entry.name.startsWith('.'));
  const found: LocalFile[] = [];
  for (const entry of files) {
    const file = join(entry.parentPath, entry.name);
    const path = file.slice(join(folder, sep).length).split(sep).join('/');
    found.push({ path, size: (await stat(file)).size, sha256: await hashOf(file) });
  }
  return found;
}

/** Three attempts: a chunk or batch already stored is accepted again. */
async function retried(work: () => Promise<unknown>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await work();
      return;
    } catch (error) {
      // An answer from the installation is final; only a lost connection is tried again.
      if (attempt === 3 || (error instanceof Failure && error.answer !== undefined)) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

const bytes = { 'content-type': 'application/octet-stream' };

async function sendChunks(at: Settings, started: Started, file: LocalFile, folder: string): Promise<void> {
  const handle = await open(join(folder, file.path));
  try {
    for (let offset = 0; offset < file.size; offset += started.chunkSize) {
      const chunk = new Uint8Array(Math.min(started.chunkSize, file.size - offset));
      await handle.read(chunk, 0, chunk.length, offset);
      const path = `/api/v1/uploads/${started.id}/blobs/${file.sha256}?offset=${offset}`;
      await retried(() => send(at, { method: 'PUT', path, body: chunk, headers: bytes }));
    }
  } finally {
    await handle.close();
  }
}

async function sendBatch(at: Settings, started: Started, files: LocalFile[], folder: string): Promise<void> {
  const parts = await Promise.all(
    files.map(async ({ path, sha256 }) => ({ sha256, bytes: new Uint8Array(await readFile(join(folder, path))) })),
  );
  const path = `/api/v1/uploads/${started.id}/batch`;
  await retried(() => send(at, { method: 'POST', path, body: encodeBatch(parts), headers: bytes }));
}

/** Uploads the folder and asks for it to be checked; answers the upload's id. */
export async function sendFolder(
  at: Settings,
  folder: string,
  target: { project?: string | undefined; organisation?: string | undefined; design?: string | undefined },
): Promise<string> {
  const files = await filesIn(folder);
  if (!files.some((file) => file.path === 'manifest.json'))
    throw new Failure(`${folder} holds no manifest.json, so it is not a bundle. For Playwright output, zip it.`);
  const named = Object.fromEntries(Object.entries(target).filter(([, value]) => value !== undefined));
  const started = await sendJson<Started>(at, 'POST', '/uploads', { ...named, files });
  const wanted = new Set(started.missing);
  // Two files with the same bytes are one stored file.
  const once = [...new Map(files.map((file) => [file.sha256, file])).values()].filter((f) => wanted.has(f.sha256));
  console.error(`${files.length} files, ${once.length} to send.`);
  await inFlight(planSends(once, started.batch), sendWidth, (task) =>
    task.kind === 'batch' ? sendBatch(at, started, task.files, folder) : sendChunks(at, started, task.file, folder),
  );
  await sendJson(at, 'POST', `/uploads/${started.id}/seal`);
  return started.id;
}
