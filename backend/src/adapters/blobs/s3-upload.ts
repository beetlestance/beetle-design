/* Writes one object: a single PUT with its SHA-256 checksum, or a multipart upload with a SHA-256
   per part for large files. The object exists only once the provider has accepted every byte; a
   failed multipart upload is aborted, so no half-written object is ever visible. */
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  PutObjectCommand,
  UploadPartCommand,
  type CompletedPart,
} from '@aws-sdk/client-s3';
import type { S3Send } from './s3-client.js';

/** Bytes to write, read a part at a time. */
export interface Source {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export interface PartSizes {
  /** Bytes per multipart part; S3 needs at least 5 MiB for every part but the last. */
  partBytes: number;
  /** Objects larger than this go as multipart uploads. */
  multipartFrom: number;
}

export const defaultParts: PartSizes = { partBytes: 8 * 1024 * 1024, multipartFrom: 16 * 1024 * 1024 };
const maxParts = 10_000;

export interface Target {
  client: S3Send;
  bucket: string;
  key: string;
}

const base64Sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('base64');

export const bytesSource = (bytes: Uint8Array): Source => ({
  size: bytes.length,
  read: async (offset, length) => bytes.subarray(offset, offset + length),
});

/** Runs `use` with the file at `path` as a source, then closes it. */
export async function withFileSource<T>(path: string, use: (source: Source) => Promise<T>): Promise<T> {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    return await use({
      size,
      read: async (offset, length) => {
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await file.read(buffer, 0, length, offset);
        return buffer.subarray(0, bytesRead);
      },
    });
  } finally {
    await file.close();
  }
}

async function multipart(target: Target, source: Source, sizes: PartSizes): Promise<void> {
  const { client, bucket: Bucket, key: Key } = target;
  const count = Math.ceil(source.size / sizes.partBytes);
  if (count > maxParts) throw new Error(`object of ${source.size} bytes needs more than ${maxParts} parts`);
  const created = await client.send(new CreateMultipartUploadCommand({ Bucket, Key, ChecksumAlgorithm: 'SHA256' }));
  const UploadId = created.UploadId;
  if (!UploadId) throw new Error('CreateMultipartUpload answered without an upload id');
  try {
    const parts: CompletedPart[] = [];
    for (let n = 0; n < count; n++) {
      const body = await source.read(n * sizes.partBytes, Math.min(sizes.partBytes, source.size - n * sizes.partBytes));
      const ChecksumSHA256 = base64Sha(body);
      const PartNumber = n + 1;
      const part = await client.send(
        new UploadPartCommand({
          Bucket,
          Key,
          UploadId,
          PartNumber,
          Body: body,
          ContentLength: body.length,
          ChecksumSHA256,
        }),
      );
      parts.push({ PartNumber, ETag: part.ETag, ChecksumSHA256 });
    }
    await client.send(new CompleteMultipartUploadCommand({ Bucket, Key, UploadId, MultipartUpload: { Parts: parts } }));
  } catch (error) {
    // The upload's parts are deleted; the error that stopped it is the one reported.
    await client.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId })).catch(() => undefined);
    throw error;
  }
}

/** Stores `source` at the target's key, its bytes checked by the provider against their SHA-256; throws
    if anything fails. */
export async function writeObject(target: Target, source: Source, sizes: PartSizes = defaultParts): Promise<void> {
  const { client, bucket: Bucket, key: Key } = target;
  if (source.size > sizes.multipartFrom) await multipart(target, source, sizes);
  else {
    const body = await source.read(0, source.size);
    if (body.length !== source.size) throw new Error('source changed size while it was read');
    await client.send(
      new PutObjectCommand({ Bucket, Key, Body: body, ContentLength: body.length, ChecksumSHA256: base64Sha(body) }),
    );
  }
}

/** As `writeObject`, then confirms the stored size. */
export async function uploadObject(target: Target, source: Source, sizes: PartSizes = defaultParts): Promise<void> {
  const { client, bucket: Bucket, key: Key } = target;
  await writeObject(target, source, sizes);
  const stored = await client.send(new HeadObjectCommand({ Bucket, Key }));
  if (stored.ContentLength !== source.size)
    throw new Error(`stored object has ${String(stored.ContentLength)} bytes, expected ${source.size}`);
}
