/* The S3-compatible client, its startup check and the error codes it reports. Credentials come
   from the AWS SDK's default chain; nothing here reads, keeps or prints them. */
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';

export interface S3Settings {
  bucket: string;
  region: string;
  /** A custom endpoint (scheme, host and port), for S3-compatible providers; AWS when absent. */
  endpoint?: URL;
  /** Key namespace for this installation; '' puts blobs at the bucket's top. */
  prefix: string;
  forcePathStyle: boolean;
}

/** The one method the blob store uses; tests pass a double. */
export type S3Send = Pick<S3Client, 'send'>;

export function s3Client(settings: S3Settings): S3Client {
  return new S3Client({
    region: settings.region,
    ...(settings.endpoint && { endpoint: settings.endpoint.origin }),
    forcePathStyle: settings.forcePathStyle,
    maxAttempts: 3,
    requestHandler: { connectionTimeout: 5_000, requestTimeout: 120_000 },
  });
}

interface SdkError {
  name?: unknown;
  Code?: unknown;
  code?: unknown;
  $metadata?: { httpStatusCode?: unknown };
}

const text = (value: unknown) => (typeof value === 'string' && /^[\w.-]{1,64}$/.test(value) ? value : undefined);

const statusOf = (error: unknown): number | undefined => {
  const status = (error as SdkError | undefined)?.$metadata?.httpStatusCode;
  return typeof status === 'number' ? status : undefined;
};

/** The SDK's error code and HTTP status, never its message, which may quote a request. */
export function errorCode(error: unknown): string {
  const e = (error ?? {}) as SdkError;
  const name = text(e.name);
  const code = text(e.Code) ?? text(e.code) ?? (name && name !== 'Error' ? name : undefined) ?? 'UnknownError';
  const status = statusOf(error);
  return status ? `${code} (HTTP ${status})` : code;
}

/** True for an object (or bucket) that is not there. */
export function isMissing(error: unknown): boolean {
  const e = (error ?? {}) as SdkError;
  return e.name === 'NotFound' || e.name === 'NoSuchKey' || e.Code === 'NoSuchKey' || statusOf(error) === 404;
}

/** Where the bucket is, for logs: the custom endpoint's origin, or AWS and the region. */
export function describeLocation(settings: S3Settings): string {
  const where = settings.endpoint ? settings.endpoint.origin : `AWS region ${settings.region}`;
  return `bucket "${settings.bucket}" at ${where}`;
}

export interface BucketCheck {
  attempts?: number;
  wait?: (ms: number) => Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A refusal (4xx: missing bucket, no permission, bad credentials) will not change by waiting. */
const refused = (error: unknown) => {
  const status = statusOf(error) ?? 0;
  return status >= 400 && status < 500;
};

const unreachable = (settings: S3Settings, error: unknown, attempt: number) =>
  new Error(
    `S3 storage (BEETLE_DESIGN_S3_BUCKET): ${describeLocation(settings)} cannot be reached, ` +
      `${errorCode(error)} after ${attempt} ${attempt === 1 ? 'attempt' : 'attempts'}`,
    { cause: error },
  );

/** Answers once the bucket can be reached with the configured credentials. A refusal fails at
    once; anything else is tried again, at most `attempts` times, before startup gives up. */
export async function checkBucket(client: S3Send, settings: S3Settings, options: BucketCheck = {}): Promise<void> {
  const attempts = options.attempts ?? 2;
  const wait = options.wait ?? sleep;
  for (let attempt = 1; ; attempt++) {
    try {
      await client.send(new HeadBucketCommand({ Bucket: settings.bucket }));
      return;
    } catch (error) {
      if (refused(error) || attempt >= attempts) throw unreachable(settings, error, attempt);
      await wait(2_000 * attempt);
    }
  }
}
