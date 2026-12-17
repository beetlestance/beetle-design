/* An in-memory stand-in for the S3 client: objects in a Map, multipart uploads, ranged GETs and the
   error shapes the SDK throws, with a hook to fail any command. For unit tests of error paths. */
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  UploadPartCommand,
  type S3Client,
} from '@aws-sdk/client-s3';

/** An error shaped like the SDK's service errors. */
export function sdkError(name: string, status?: number): Error {
  return Object.assign(new Error(`${name} message that must not be shown`), {
    name,
    ...(status && { $metadata: { httpStatusCode: status } }),
  });
}

type Command = { input: Record<string, unknown> };

export interface S3Double {
  client: Pick<S3Client, 'send'>;
  objects: Map<string, Buffer>;
  /** Command names in the order sent. */
  sent: string[];
  /** Return an error to make that command fail. */
  fail: (name: string, input: Record<string, unknown>) => Error | undefined;
}

function body(bytes: Buffer) {
  return Object.assign(Readable.from([bytes]), { transformToByteArray: async () => new Uint8Array(bytes) });
}

function ranged(bytes: Buffer, range: unknown): Buffer {
  if (typeof range !== 'string') return bytes;
  const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(range) ?? [];
  if (Number(from) >= bytes.length) throw sdkError('InvalidRange', 416);
  return bytes.subarray(Number(from), Number(to) + 1);
}

export function s3Double(): S3Double {
  const objects = new Map<string, Buffer>();
  const uploads = new Map<string, Map<number, Buffer>>();
  const double: S3Double = { objects, sent: [], fail: () => undefined, client: undefined as never };
  const found = (key: string) => {
    const bytes = objects.get(key);
    if (!bytes) throw sdkError('NotFound', 404);
    return bytes;
  };
  const parts = (input: Record<string, unknown>) => {
    const upload = uploads.get(String(input.UploadId));
    if (!upload) throw sdkError('NoSuchUpload', 404);
    return upload;
  };
  const put = (input: Record<string, unknown>) => {
    const bytes = Buffer.from(input.Body as Uint8Array);
    if (createHash('sha256').update(bytes).digest('base64') !== input.ChecksumSHA256) throw sdkError('BadDigest', 400);
    objects.set(String(input.Key), bytes);
    return {};
  };
  const get = (input: Record<string, unknown>) => {
    if (!objects.has(String(input.Key))) throw sdkError('NoSuchKey', 404);
    return { Body: body(ranged(found(String(input.Key)), input.Range)) };
  };
  const complete = (input: Record<string, unknown>) => {
    const sorted = [...parts(input).entries()].sort(([a], [b]) => a - b).map(([, part]) => part);
    objects.set(String(input.Key), Buffer.concat(sorted));
    uploads.delete(String(input.UploadId));
    return {};
  };
  const handlers = new Map<unknown, (input: Record<string, unknown>) => unknown>([
    [HeadBucketCommand, () => ({})],
    [HeadObjectCommand, (input) => ({ ContentLength: found(String(input.Key)).length })],
    [GetObjectCommand, get],
    [PutObjectCommand, put],
    [DeleteObjectCommand, (input) => objects.delete(String(input.Key)) && {}],
    [
      CreateMultipartUploadCommand,
      () => (uploads.set(`upload-${uploads.size + 1}`, new Map()), { UploadId: `upload-${uploads.size}` }),
    ],
    [
      UploadPartCommand,
      (input) => (
        parts(input).set(Number(input.PartNumber), Buffer.from(input.Body as Uint8Array)),
        { ETag: `"${String(input.PartNumber)}"` }
      ),
    ],
    [CompleteMultipartUploadCommand, complete],
    [AbortMultipartUploadCommand, (input) => uploads.delete(String(input.UploadId)) && {}],
  ]);
  const handle = (command: Command): unknown => {
    const handler = handlers.get(command.constructor);
    if (!handler) throw new Error(`the double does not answer ${command.constructor.name}`);
    return handler(command.input);
  };
  const send = async (command: Command) => {
    const name = command.constructor.name;
    double.sent.push(name);
    const error = double.fail(name, command.input);
    if (error) throw error;
    return handle(command);
  };
  double.client = { send } as unknown as Pick<S3Client, 'send'>;
  return double;
}
