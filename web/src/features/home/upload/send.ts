/* Sends a read bundle through the upload protocol a push uses (start, batches and chunks, seal,
   poll), with the browser session instead of a token (decisions 017 and 018). Small files
   go several to a request, four requests in flight; the installation checks everything again. */
import {
  checkBatchResponse,
  checkChunkResponse,
  checkUploadResponse,
  checkUploadStatus,
  encodeBatch,
  inFlight,
  planSends,
  sendWidth,
  type BatchLimits,
  type UploadStatus,
} from '@beetle-design/contracts';
import { ApiError, csrfToken, getJson, write } from '../../../app/api.js';
import { sha256, type BundleFile } from './bundle.js';
import { unpack } from './unpack.js';
import { quote, ZipRefusal, type ZipSource } from './zip.js';

export interface Sending {
  /** Called once the installation has the upload, so Home's activity can list it. */
  started: (id: string) => void;
  /** Whole files only: bytes of the files the installation has stored, of the total to send. */
  sent: (bytes: number, total: number) => void;
  /** Aborted when the person cancels: files under way stop, and no further request is made. */
  signal?: AbortSignal;
  /** Milliseconds between polls while the installation checks images. */
  every?: number;
  /** Milliseconds before the first retry of a request that got no answer or a server error. */
  retryAfter?: number;
}

interface At {
  id: string;
  csrf: string;
  chunk: number;
  retryAfter: number;
  batch?: BatchLimits | undefined;
  signal?: AbortSignal | undefined;
}

const json = (body: unknown) => ({ body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
const octets = { 'content-type': 'application/octet-stream' };
const retryable = (error: unknown) =>
  error instanceof ApiError &&
  error.code !== 'bad_response' &&
  (error.status === undefined || error.status >= 500 || error.status === 429);

/** Up to three attempts when there was no answer or a server error, as `push` does. */
async function attempts<T>(at: At, request: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    at.signal?.throwIfAborted();
    try {
      return await request();
    } catch (error) {
      if (attempt === 3 || !retryable(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, at.retryAfter * attempt));
    }
  }
}

/** Unpacks a file again and checks it is the one that was hashed when the archive was read. */
async function unpacked(source: ZipSource, file: BundleFile): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await unpack(source, file.entry, file.range);
  if ((await sha256(bytes)) !== file.sha256) throw new ZipRefusal(`${quote(file.path)} changed while it was sent.`);
  return bytes as Uint8Array<ArrayBuffer>;
}

async function sendChunks(source: ZipSource, file: BundleFile, at: At) {
  const bytes = await unpacked(source, file);
  for (let offset = 0; offset < bytes.length; offset += at.chunk) {
    const body = bytes.subarray(offset, offset + at.chunk);
    const init = { method: 'PUT', csrf: at.csrf, body, headers: octets, signal: at.signal ?? null };
    const path = `/uploads/${at.id}/blobs/${file.sha256}?offset=${offset}`;
    await attempts(at, () => write(path, init, checkChunkResponse));
  }
}

async function sendBatch(source: ZipSource, files: BundleFile[], at: At) {
  const parts = [];
  for (const file of files) parts.push({ sha256: file.sha256, bytes: await unpacked(source, file) });
  const body = encodeBatch(parts);
  const init = { method: 'POST', csrf: at.csrf, body, headers: octets, signal: at.signal ?? null };
  const answer = await attempts(at, () => write(`/uploads/${at.id}/batch`, init, checkBatchResponse));
  if (answer.files !== files.length)
    throw new ApiError('bad_response', `The installation stored ${answer.files} of ${files.length} files.`);
}

/** Batches go four at a time; a large file (up to 40 MiB) is unpacked one at a time, so the page
    holds at most one large file and a few batches. */
async function sendAll(source: ZipSource, files: readonly BundleFile[], at: At, sent: (bytes: number) => void) {
  let turn: Promise<unknown> = Promise.resolve();
  const oneLarge = (file: BundleFile) => {
    const run = turn.then(() => sendChunks(source, file, at));
    turn = run.catch(() => undefined);
    return run;
  };
  await inFlight(planSends(files, at.batch), sendWidth, async (task) => {
    if (task.kind === 'chunks') await oneLarge(task.file);
    else await sendBatch(source, task.files, at);
    sent((task.kind === 'chunks' ? [task.file] : task.files).reduce((sum, f) => sum + f.size, 0));
  });
}

/** Starts the upload, sends the files the installation lacks, seals, and waits for the image
    checks. Answers the final status: sealed with the revision, or refused with the reason. */
export async function sendBundle(
  source: ZipSource,
  files: readonly BundleFile[],
  on: Sending,
  organisation?: string,
): Promise<UploadStatus> {
  on.signal?.throwIfAborted();
  const csrf = await csrfToken();
  on.signal?.throwIfAborted();
  const listing = files.map(({ path, size, sha256: hash }) => ({ path, size, sha256: hash }));
  const body = { files: listing, ...(organisation ? { organisation } : {}) };
  const upload = await write('/uploads', { method: 'POST', csrf, ...json(body) }, checkUploadResponse);
  on.started(upload.id);
  on.signal?.throwIfAborted();
  const missing = new Set(upload.missing);
  const sending = files.filter((f) => missing.delete(f.sha256));
  const total = sending.reduce((sum, f) => sum + f.size, 0);
  let sent = 0;
  on.sent(0, total);
  const { id, chunkSize: chunk, batch } = upload;
  const at = { id, csrf, chunk, batch, retryAfter: on.retryAfter ?? 500, signal: on.signal };
  await sendAll(source, sending, at, (bytes) => on.sent((sent += bytes), total));
  on.signal?.throwIfAborted();
  const status = await write(`/uploads/${upload.id}/seal`, { method: 'POST', csrf }, checkUploadStatus);
  return untilChecked(status, on.every);
}

/** Polls a sealed upload while the installation checks its images; answers the final status. */
export async function untilChecked(status: UploadStatus, every = 1000): Promise<UploadStatus> {
  let now = status;
  while (now.state === 'checking') {
    await new Promise((resolve) => setTimeout(resolve, every));
    now = await getJson(`/uploads/${now.id}`, checkUploadStatus);
  }
  return now;
}
