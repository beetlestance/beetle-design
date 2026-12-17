/* Chooses where committed blobs live: the data volume, or the S3-compatible bucket that
   BEETLE_DESIGN_S3_BUCKET names, which must answer before the backend starts. */
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { checkBucket, describeLocation, s3Client, type BucketCheck } from '../adapters/blobs/s3-client.js';
import { s3BlobStore } from '../adapters/blobs/s3-blob-store.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { Config } from './config.js';

/** One line for the startup log saying where blobs are kept. */
export function describeBlobs(config: Pick<Config, 's3'>): string {
  if (!config.s3) return 'Blobs are stored on the data volume.';
  const prefix = config.s3.prefix ? `, prefix "${config.s3.prefix}/"` : '';
  return `Blobs are stored in S3-compatible storage: ${describeLocation(config.s3)}${prefix}.`;
}

/** The blob store for this configuration. Throws, naming the bucket and the SDK's error code,
    when the bucket cannot be reached after a bounded retry. */
export async function openBlobStore(config: Pick<Config, 'dataDir' | 's3'>, check?: BucketCheck): Promise<BlobStore> {
  if (!config.s3) return fsBlobStore(config.dataDir);
  const client = s3Client(config.s3);
  await checkBucket(client, config.s3, check);
  return s3BlobStore({ client, settings: config.s3, dataDir: config.dataDir });
}
