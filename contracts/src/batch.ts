/* The body of `POST /uploads/{id}/batch` (operations.json, sendBatch; decision 018) and how a
   client splits the files an upload is missing into requests. Shared by `push` and the page. */

/** A file of at most this size goes in a batch; a larger one goes in chunks. */
export const smallFileBytes = 1024 * 1024;
/** Requests a client keeps in flight at once. */
export const sendWidth = 4;

const countBytes = 4;
const fileHeaderBytes = 36;

/** What the installation advertises in the upload response: most bytes per body, most files. */
export interface BatchLimits {
  bytes: number;
  files: number;
}

/** One request's worth of work: several small files in one batch, or one file in chunks. */
export type SendTask<F> = { kind: 'batch'; files: F[] } | { kind: 'chunks'; file: F };

/** Packs small files in order into batches within the limits; every other file is sent in
    chunks. Without limits (an installation that does not offer batches) every file is chunked. */
export function planSends<F extends { size: number }>(files: readonly F[], limits?: BatchLimits): SendTask<F>[] {
  const tasks: SendTask<F>[] = [];
  let open: F[] = [];
  let bytes = countBytes;
  const close = () => {
    if (open.length) tasks.push({ kind: 'batch', files: open });
    open = [];
    bytes = countBytes;
  };
  for (const file of files) {
    const cost = fileHeaderBytes + file.size;
    if (!limits || file.size > smallFileBytes || countBytes + cost > limits.bytes) {
      tasks.push({ kind: 'chunks', file });
      continue;
    }
    if (bytes + cost > limits.bytes || open.length === limits.files) close();
    open.push(file);
    bytes += cost;
  }
  close();
  return tasks;
}

/** Big-endian: a u32 count, then per file its raw SHA-256 (32 bytes), a u32 length and the bytes. */
export function encodeBatch(parts: readonly { sha256: string; bytes: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, p) => sum + fileHeaderBytes + p.bytes.length, countBytes);
  const body = new Uint8Array(total);
  const view = new DataView(body.buffer);
  view.setUint32(0, parts.length);
  let at = countBytes;
  for (const { sha256, bytes } of parts) {
    if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`Not a SHA-256: ${sha256}`);
    for (let i = 0; i < 32; i++) body[at + i] = parseInt(sha256.slice(i * 2, i * 2 + 2), 16);
    view.setUint32(at + 32, bytes.length);
    body.set(bytes, at + fileHeaderBytes);
    at += fileHeaderBytes + bytes.length;
  }
  return body;
}

/** Runs `work` over `items` with at most `width` in flight. The first failure stops new work
    from starting and is thrown once the work already in flight has settled. */
export async function inFlight<T>(items: readonly T[], width: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failure: { cause: unknown } | undefined;
  const worker = async () => {
    while (!failure && next < items.length) {
      const item = items[next++] as T;
      try {
        await work(item);
      } catch (cause) {
        failure ??= { cause };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, worker));
  if (failure) throw failure.cause;
}
