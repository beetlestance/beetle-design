/* Committed blobs in an S3-compatible bucket at <prefix>/blobs/<sha256>; staging stays on the data
   volume so an interrupted push resumes at its offset. Publish checks the staged file's SHA-256,
   uploads it and answers true only once the provider has stored it; the caller records the blob
   after that, so metadata never names an object that is not there. */
import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  type ListObjectsV2CommandOutput,
} from '@aws-sdk/client-s3';
import type { BlobStore, StoredBlob } from '../../ports/blob-store.js';
import { isMissing, type S3Send, type S3Settings } from './s3-client.js';
import { bytesSource, defaultParts, uploadObject, withFileSource, writeObject, type PartSizes } from './s3-upload.js';
import { checkedHash, fileHash, staging } from './staging.js';

export interface S3BlobStoreOptions {
  client: S3Send;
  settings: Pick<S3Settings, 'bucket' | 'prefix'>;
  /** The data volume, for per-upload staging. */
  dataDir: string;
  parts?: PartSizes;
}

/** The object key for a blob: `<prefix>/blobs/<sha256>`, or `blobs/<sha256>` without a prefix. */
export const blobKey = (prefix: string, sha: string) => `${prefix ? `${prefix}/` : ''}blobs/${checkedHash(sha)}`;

/** The SDK's body in Node: an async iterable stream that can also be read whole. */
interface Body extends AsyncIterable<Uint8Array> {
  transformToByteArray(): Promise<Uint8Array>;
}

const hash = /^[0-9a-f]{64}$/;

type Listed = NonNullable<ListObjectsV2CommandOutput['Contents']>[number];

/** The blob an object directly at `<Prefix><sha256>` holds; undefined for any other key. */
function blobOf(object: Listed, Prefix: string): StoredBlob | undefined {
  const key = object.Key ?? '';
  const sha256 = key.slice(Prefix.length);
  if (!key.startsWith(Prefix) || !hash.test(sha256) || !object.LastModified) return undefined;
  return { sha256, size: object.Size ?? 0, modified: object.LastModified };
}

/** Every blob object under `<prefix>/blobs/`, a page of up to 1,000 keys at a time. Needs
    `s3:ListBucket`. */
async function* listBlobs(client: S3Send, Bucket: string, prefix: string): AsyncIterable<StoredBlob> {
  const Prefix = `${prefix ? `${prefix}/` : ''}blobs/`;
  let ContinuationToken: string | undefined;
  do {
    const page: ListObjectsV2CommandOutput = await client.send(
      new ListObjectsV2Command({ Bucket, Prefix, ...(ContinuationToken && { ContinuationToken }) }),
    );
    for (const object of page.Contents ?? []) {
      const blob = blobOf(object, Prefix);
      if (blob) yield blob;
    }
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
}

export function s3BlobStore(options: S3BlobStoreOptions): BlobStore {
  const { client, settings } = options;
  const Bucket = settings.bucket;
  const parts = options.parts ?? defaultParts;
  const stage = staging(options.dataDir);
  const key = (sha: string) => blobKey(settings.prefix, sha);

  const size = async (sha: string): Promise<number> => {
    try {
      return (await client.send(new HeadObjectCommand({ Bucket, Key: key(sha) }))).ContentLength ?? 0;
    } catch (error) {
      if (isMissing(error)) return 0;
      throw error;
    }
  };
  const get = async (sha: string, Range?: string) => {
    const answer = await client.send(new GetObjectCommand({ Bucket, Key: key(sha), ...(Range && { Range }) }));
    if (!answer.Body) throw new Error('GetObject answered without a body');
    return { length: answer.ContentLength, body: answer.Body as unknown as Body };
  };
  /** Content-addressed: an object already at the key with the same size is this blob. */
  const stored = async (sha: string, bytes: number) => (await size(sha)) === bytes;

  return {
    staged: stage.staged,
    sameAt: stage.sameAt,
    append: stage.append,
    discard: stage.discard,
    stagingFolders: stage.stagingFolders,
    list: () => listBlobs(client, Bucket, settings.prefix),
    publish: async (upload, sha) => {
      const staged = stage.part(upload, sha);
      if ((await fileHash(staged)) !== sha) {
        await rm(staged, { force: true });
        return false;
      }
      // A failure throws and keeps the staged file: resending the last chunk publishes again.
      await withFileSource(staged, async (source) => {
        if (!(await stored(sha, source.size)))
          await uploadObject({ client, bucket: Bucket, key: key(sha) }, source, parts);
      });
      await rm(staged, { force: true });
      return true;
    },
    head: async (sha, bytes) => {
      if (bytes <= 0) return new Uint8Array(0);
      try {
        return await (await get(sha, `bytes=0-${bytes - 1}`)).body.transformToByteArray();
      } catch (error) {
        // An empty object has no byte 0 to start a range at.
        if ((error as { name?: unknown }).name === 'InvalidRange') return new Uint8Array(0);
        throw error;
      }
    },
    read: async (sha) => (await get(sha)).body.transformToByteArray(),
    open: async (sha) => {
      const { length, body } = await get(sha);
      if (length === undefined) throw new Error('GetObject answered without a length');
      return { size: length, bytes: body };
    },
    size,
    remove: async (sha) => {
      try {
        await client.send(new DeleteObjectCommand({ Bucket, Key: key(sha) }));
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    },
    put: async (bytes) => {
      const sha = createHash('sha256').update(bytes).digest('hex');
      if (await stored(sha, bytes.length)) return { sha256: sha, written: false };
      await writeObject({ client, bucket: Bucket, key: key(sha) }, bytesSource(bytes), parts);
      return { sha256: sha, written: true };
    },
  };
}
