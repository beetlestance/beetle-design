/* push: hash the bundle, start an upload, send only the missing blobs in chunks, then seal. */
import { open } from 'node:fs/promises';
import {
  checkChunkResponse,
  checkSealResponse,
  checkUploadResponse,
  type SealResponse,
} from '@beetle-design/contracts';
import type { LocalBundle, LocalFile } from './adapters/bundle.js';
import type { Client } from './client.js';
import { sha256File } from './hash.js';

export type Log = (line: string) => void;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en')} ${count === 1 ? one : many}`;

async function sendFile(api: Client, upload: string, file: LocalFile & { sha256: string }, chunkSize: number) {
  const handle = await open(file.absolute, 'r');
  try {
    for (let offset = 0; offset < file.size;) {
      const length = Math.min(chunkSize, file.size - offset);
      const buffer = new Uint8Array(length);
      const { bytesRead } = await handle.read(buffer, 0, length, offset);
      if (bytesRead !== length) throw new Error(`${file.path} changed while it was being sent.`);
      const answer = await api.call(
        'PUT',
        `/uploads/${upload}/blobs/${file.sha256}?offset=${offset}`,
        checkChunkResponse,
        buffer,
      );
      offset = answer.offset;
      if (answer.complete) return;
    }
  } finally {
    await handle.close();
  }
}

export async function push(api: Client, bundle: LocalBundle, log: Log, project?: string): Promise<SealResponse> {
  const total = bundle.files.reduce((sum, f) => sum + f.size, 0);
  const { manifest } = bundle;
  const counts = `${n(manifest.cases.length, 'case')}, ${n(manifest.shots.length, 'shot')}, ${n(manifest.boards.length, 'board')}`;
  log(
    `Bundle ${manifest.product.name} ${manifest.product.revision}: ${counts}; ${n(bundle.files.length, 'file')}, ${mb(total)}.`,
  );
  const files = [];
  for (const file of bundle.files) files.push({ ...file, sha256: await sha256File(file.absolute) });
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
  return api.call('POST', `/uploads/${upload.id}/seal`, checkSealResponse);
}

export function describe(result: SealResponse): string {
  const s = result.revision.summary;
  return [
    `Published ${result.project.name} ${result.revision.label} as revision ${result.revision.id} of project ${result.project.id}.`,
    `${n(s.cases, 'case')}, ${n(s.shots, 'shot')} (${n(s.missingShots, 'expected shot')} missing), ${n(s.boards, 'board')},`,
    `${n(s.scannedShots, 'shot')} scanned and ${s.shots - s.scannedShots} not scanned, ${n(s.findings, 'finding')}.`,
  ].join('\n');
}
