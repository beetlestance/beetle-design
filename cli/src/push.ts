/* push: hash the bundle, start an upload, send only the missing blobs in chunks, then seal. */
import { open } from 'node:fs/promises';
import {
  checkChunkResponse,
  checkUploadResponse,
  checkUploadStatus,
  type UploadStatus,
} from '@beetle-design/contracts';
import { createHash } from 'node:crypto';
import type { LocalBundle, LocalFile } from './local-bundle.js';
import { InstallationError, type Client } from './client.js';
import { sha256File } from './hash.js';

export type Log = (line: string) => void;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en')} ${count === 1 ? one : many}`;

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

async function sendFile(api: Client, upload: string, file: LocalFile & { sha256: string }, chunkSize: number) {
  for await (const [offset, bytes] of pieces(file, chunkSize)) {
    const answer = await api.call(
      'PUT',
      `/uploads/${upload}/blobs/${file.sha256}?offset=${offset}`,
      checkChunkResponse,
      bytes,
    );
    if (answer.complete) return;
    if (answer.offset !== offset + bytes.length)
      throw new Error(
        `The installation holds ${answer.offset} bytes of ${file.path}; expected ${offset + bytes.length}.`,
      );
  }
}

const hashOf = (file: LocalFile) =>
  file.sha256 ??
  ('bytes' in file.source
    ? Promise.resolve(createHash('sha256').update(file.source.bytes).digest('hex'))
    : sha256File(file.source.file));

/** One line naming the bundle and its size, printed before anything is sent. */
export function bundleLine(bundle: LocalBundle): string {
  const total = bundle.files.reduce((sum, f) => sum + f.size, 0);
  const { manifest } = bundle;
  const counts = `${n(manifest.cases.length, 'case')}, ${n(manifest.shots.length, 'shot')}, ${n(manifest.boards.length, 'board')}`;
  return `Bundle ${manifest.product.name} ${manifest.product.revision}: ${counts}; ${n(bundle.files.length, 'file')}, ${mb(total)}.`;
}

export interface Published {
  project: NonNullable<UploadStatus['project']>;
  revision: NonNullable<UploadStatus['revision']>;
}

export interface Waiting {
  sleep: (ms: number) => Promise<void>;
  /** Milliseconds between polls of the seal. */
  every: number;
}

const realWaiting: Waiting = { sleep: (ms) => new Promise((r) => setTimeout(r, ms)), every: 1000 };

/** About every tenth of the way, so a large bundle shows it is moving without flooding the log. */
const due = (checked: number, total: number, reported: number) =>
  reported < 0 || (checked !== reported && (checked === total || checked - reported >= Math.ceil(total / 10)));

/** The published revision, or the refusal as an error. */
function settled(status: UploadStatus): Published {
  if (status.state === 'sealed' && status.project && status.revision)
    return { project: status.project, revision: status.revision };
  if (status.state === 'refused')
    throw new InstallationError('bundle_refused', status.reason ?? 'The installation refused the bundle.', 422);
  throw new InstallationError(
    'seal_stopped',
    status.reason ?? 'The installation stopped checking this upload (it may have restarted); push again.',
    409,
  );
}

/** Polls the seal until the installation has published or refused the bundle. */
async function awaitSeal(api: Client, first: UploadStatus, log: Log, waiting: Waiting): Promise<Published> {
  let status = first;
  let reported = -1;
  while (status.state === 'checking') {
    const { checked, total } = status.images ?? { checked: 0, total: 0 };
    if (due(checked, total, reported)) {
      log(`Decoded ${checked} of ${n(total, 'image')} and made thumbnails.`);
      reported = checked;
    }
    await waiting.sleep(waiting.every);
    status = await api.call('GET', `/uploads/${status.id}`, checkUploadStatus);
  }
  return settled(status);
}

export async function push(
  api: Client,
  bundle: LocalBundle,
  log: Log,
  project?: string,
  waiting: Waiting = realWaiting,
): Promise<Published> {
  log(bundleLine(bundle));
  for (const note of bundle.notes ?? []) log(note);
  const files = [];
  for (const file of bundle.files) files.push({ ...file, sha256: await hashOf(file) });
  const request = {
    files: files.map(({ path, size, sha256 }) => ({ path, size, sha256 })),
    ...(project ? { project } : {}),
  };
  const upload = await api.call('POST', '/uploads', checkUploadResponse, request);
  const missing = new Set(upload.missing);
  const toSend = files.filter((f) => missing.has(f.sha256) && missing.delete(f.sha256));
  const bytes = toSend.reduce((sum, f) => sum + f.size, 0);
  log(`The installation needs ${toSend.length} of ${files.length} files (${mb(bytes)}).`);
  let sent = 0;
  for (const [index, file] of toSend.entries()) {
    await sendFile(api, upload.id, file, upload.chunkSize);
    sent += file.size;
    if (index === toSend.length - 1 || index % 50 === 49)
      log(`Sent ${index + 1} of ${toSend.length} files, ${mb(sent)} of ${mb(bytes)}.`);
  }
  log('Checking the bundle on the installation.');
  const sealing = await api.call('POST', `/uploads/${upload.id}/seal`, checkUploadStatus);
  return awaitSeal(api, sealing, log, waiting);
}

export function describe(result: Published): string {
  const s = result.revision.summary;
  return [
    `Published ${result.project.name} ${result.revision.label} as revision ${result.revision.id} of project ${result.project.id}.`,
    `${n(s.cases, 'case')}, ${n(s.shots, 'shot')} (${n(s.missingShots, 'expected shot')} missing), ${n(s.boards, 'board')},`,
    `${n(s.scannedShots, 'shot')} scanned and ${s.shots - s.scannedShots} not scanned, ${n(s.findings, 'finding')}.`,
  ].join('\n');
}
