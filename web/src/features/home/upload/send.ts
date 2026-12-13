/* Sends a read bundle through the upload protocol a push uses (start, chunks, seal, poll), with the
   browser session instead of the push token (decision 017). The installation checks everything again. */
import {
  checkChunkResponse,
  checkUploadResponse,
  checkUploadStatus,
  type UploadStatus,
} from '@beetle-design/contracts';
import { csrfToken, getJson, write } from '../../../app/api.js';
import { sha256, type BundleFile } from './bundle.js';
import { unpack } from './unpack.js';
import { quote, ZipRefusal, type ZipSource } from './zip.js';

export interface Sending {
  /** Called once the installation has the upload, so Home's activity can list it. */
  started: (id: string) => void;
  sent: (bytes: number, total: number) => void;
  /** Milliseconds between polls while the installation checks images. */
  every?: number;
}

const json = (body: unknown) => ({ body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

async function sendFile(source: ZipSource, file: BundleFile, at: { id: string; csrf: string; chunk: number }) {
  const bytes = await unpack(source, file.entry, file.range);
  if ((await sha256(bytes)) !== file.sha256) throw new ZipRefusal(`${quote(file.path)} changed while it was sent.`);
  for (let offset = 0; offset < bytes.length; offset += at.chunk) {
    const piece = bytes.subarray(offset, offset + at.chunk);
    await write(
      `/uploads/${at.id}/blobs/${file.sha256}?offset=${offset}`,
      {
        method: 'PUT',
        csrf: at.csrf,
        body: piece as Uint8Array<ArrayBuffer>,
        headers: { 'content-type': 'application/octet-stream' },
      },
      checkChunkResponse,
    );
  }
  return bytes.length;
}

/** Starts the upload, sends the files the installation lacks, seals, and waits for the image
    checks. Answers the final status: sealed with the revision, or refused with the reason. */
export async function sendBundle(source: ZipSource, files: readonly BundleFile[], on: Sending): Promise<UploadStatus> {
  const csrf = await csrfToken();
  const listing = files.map(({ path, size, sha256: hash }) => ({ path, size, sha256: hash }));
  const upload = await write('/uploads', { method: 'POST', csrf, ...json({ files: listing }) }, checkUploadResponse);
  on.started(upload.id);
  const missing = new Set(upload.missing);
  const sending = files.filter((f) => missing.delete(f.sha256));
  const total = sending.reduce((sum, f) => sum + f.size, 0);
  let sent = 0;
  on.sent(0, total);
  for (const file of sending) {
    sent += await sendFile(source, file, { id: upload.id, csrf, chunk: upload.chunkSize });
    on.sent(sent, total);
  }
  let status = await write(`/uploads/${upload.id}/seal`, { method: 'POST', csrf }, checkUploadStatus);
  while (status.state === 'checking') {
    await new Promise((resolve) => setTimeout(resolve, on.every ?? 1000));
    status = await getJson(`/uploads/${upload.id}`, checkUploadStatus);
  }
  return status;
}
