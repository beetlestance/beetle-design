/* Sends the files an upload is missing (decision 018): small files packed into batches, larger
   ones in chunks, four requests in flight. Each request keeps the client's own retries. */
import { open, readFile } from 'node:fs/promises';
import {
  checkBatchResponse,
  checkChunkResponse,
  encodeBatch,
  inFlight,
  planSends,
  sendWidth,
  type BatchLimits,
} from '@beetle-design/contracts';
import type { Client } from './client.js';
import type { LocalFile } from './local-bundle.js';

export type Hashed = LocalFile & { sha256: string };

export interface Target {
  upload: string;
  chunkSize: number;
  batch?: BatchLimits | undefined;
}

/** The file's bytes in order, `size` at a time, from memory or from disk. */
async function* pieces(file: LocalFile, size: number): AsyncGenerator<[number, Uint8Array]> {
  if ('bytes' in file.source) {
    for (let offset = 0; offset < file.size; offset += size)
      yield [offset, file.source.bytes.subarray(offset, offset + size)];
    return;
  }
  const handle = await open(file.source.file, 'r');
  try {
    for (let offset = 0; offset < file.size; offset += size) {
      const buffer = new Uint8Array(Math.min(size, file.size - offset));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset);
      if (bytesRead !== buffer.length) throw new Error(`${file.path} changed while it was being sent.`);
      yield [offset, buffer];
    }
  } finally {
    await handle.close();
  }
}

async function sendChunks(api: Client, at: Target, file: Hashed) {
  for await (const [offset, bytes] of pieces(file, at.chunkSize)) {
    const path = `/uploads/${at.upload}/blobs/${file.sha256}?offset=${offset}`;
    const answer = await api.call('PUT', path, checkChunkResponse, bytes);
    if (answer.complete) return;
    if (answer.offset !== offset + bytes.length)
      throw new Error(
        `The installation holds ${answer.offset} bytes of ${file.path}; expected ${offset + bytes.length}.`,
      );
  }
}

async function bytesOf(file: LocalFile): Promise<Uint8Array> {
  const bytes = 'bytes' in file.source ? file.source.bytes : await readFile(file.source.file);
  if (bytes.length !== file.size) throw new Error(`${file.path} changed while it was being sent.`);
  return bytes;
}

async function sendBatch(api: Client, at: Target, files: Hashed[]) {
  const parts = await Promise.all(files.map(async (f) => ({ sha256: f.sha256, bytes: await bytesOf(f) })));
  const body = encodeBatch(parts);
  const answer = await api.call('POST', `/uploads/${at.upload}/batch`, checkBatchResponse, body);
  if (answer.files !== files.length)
    throw new Error(`The installation stored ${answer.files} of the ${files.length} files in a batch.`);
}

/** Sends every file; `done` hears each finished request's whole files and their bytes. */
export async function sendFiles(
  api: Client,
  at: Target,
  files: readonly Hashed[],
  done: (files: number, bytes: number) => void,
  width = sendWidth,
): Promise<void> {
  await inFlight(planSends(files, at.batch), width, async (task) => {
    if (task.kind === 'chunks') await sendChunks(api, at, task.file);
    else await sendBatch(api, at, task.files);
    const sent = task.kind === 'chunks' ? [task.file] : task.files;
    done(
      sent.length,
      sent.reduce((sum, f) => sum + f.size, 0),
    );
  });
}
