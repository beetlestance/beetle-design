/* The batch body (decision 018): several whole files in one request. Big-endian: a u32 count,
   then per file its raw SHA-256 (32 bytes), a u32 length and that many bytes. The declared
   lengths must account for every byte of the body, no more and no less. */
import { limits } from './limits.js';
import { fail, type Outcome } from './upload.js';

export interface BatchFile {
  sha256: string;
  bytes: Uint8Array;
}

const fileHeader = 36;

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

const refused = (message: string) => fail(400, 'invalid_batch', message);

function countOf(view: DataView): Outcome<number> {
  if (view.byteLength < 4) return refused('The batch is shorter than its file count.');
  const count = view.getUint32(0);
  if (count < 1 || count > limits.batchFiles)
    return refused(`A batch holds 1 to ${limits.batchFiles} files; this one says ${count}.`);
  return { ok: true, value: count };
}

/** Splits a batch body into its files, or refuses it with a sentence. Hashes are not checked
    here: each file is hashed when it is stored, as a chunk is. */
export function parseBatch(body: Uint8Array): Outcome<BatchFile[]> {
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
  const count = countOf(view);
  if (!count.ok) return count;
  const files: BatchFile[] = [];
  let at = 4;
  for (let index = 0; index < count.value; index++) {
    if (at + fileHeader > body.length) return refused(`The batch ends inside the header of file ${index + 1}.`);
    const sha256 = hex(body.subarray(at, at + 32));
    const length = view.getUint32(at + 32);
    at += fileHeader;
    if (length < 1) return refused(`File ${index + 1} of the batch is empty.`);
    if (at + length > body.length) return refused(`File ${index + 1} of the batch is cut short.`);
    files.push({ sha256, bytes: body.subarray(at, at + length) });
    at += length;
  }
  if (at !== body.length) return refused(`The batch has ${body.length - at} bytes after its last file.`);
  return { ok: true, value: files };
}
