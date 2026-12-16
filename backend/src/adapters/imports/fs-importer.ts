/* Imports on the data volume: each one owns staging/import-<random>/, holding the received
   archive.zip and the files/ it unpacks to. The folder is removed when the import ends; one left
   by a crash is removed at the next start (sweepImports). */
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, open, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fail, type Outcome } from '../../domain/upload.js';
import type { ConvertedBundle, ConvertOptions, Importer, ImportWorkspace } from '../../ports/importer.js';
import { convertFolder, inArchiveWords } from './convert.js';
import { unpackArchive } from './unpack.js';
import { ZipRefusal } from './zip.js';

const prefix = 'import-';
const GiB = 1024 * 1024 * 1024;

/** The most bytes one archive may have: 4 GiB, as the page's reader allows unpacked. */
export const archiveBytes = 4 * GiB;

/** Problems in the archive's content, as opposed to failures inside the installation. */
const contentCodes = new Set(['ENOENT', 'ENOTDIR', 'EISDIR']);

/** An adapter's own sentence (a plain Error), unreadable JSON, or a file the archive lacks. */
function isContent(error: unknown): error is Error {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string') return contentCodes.has(code);
  return error.constructor === Error || error instanceof SyntaxError;
}

export const tooLarge = (limit: number) =>
  fail(
    413,
    'body_too_large',
    `The archive is larger than ${limit.toLocaleString('en')} bytes, the most one import takes.`,
  );

/** Stores the body, hashing it. Past the limit it stops reading without consuming the rest: the
    answer closes the connection, which ends the body. */
async function receive(file: string, body: AsyncIterable<Uint8Array>, limit: number) {
  const out = await open(file, 'wx', 0o600);
  const hash = createHash('sha256');
  const pieces = body[Symbol.asyncIterator]();
  let size = 0;
  try {
    for (let next = await pieces.next(); !next.done; next = await pieces.next()) {
      size += next.value.length;
      if (size > limit) return tooLarge(limit);
      hash.update(next.value);
      await out.write(next.value);
    }
  } catch {
    return fail(400, 'invalid_request', 'The archive did not arrive whole; send it again.');
  } finally {
    await out.close();
  }
  return { ok: true as const, value: { size, sha256: hash.digest('hex') } };
}

/** A sentence for a refusal from the reader or an adapter; anything else is the installation's fault. */
async function refusal(error: unknown, folder: string): Promise<Outcome<never>> {
  if (error instanceof ZipRefusal) return fail(422, 'archive_refused', error.message);
  if (!isContent(error)) throw error;
  const message = (await inArchiveWords(error.message, folder)).slice(0, 1000);
  return fail(422, 'bundle_refused', message);
}

function workspace(folder: string, limit: number, generator: string): ImportWorkspace {
  const archive = join(folder, 'archive.zip');
  const files = join(folder, 'files');
  let received = 0;
  return {
    receive: async (body) => {
      const outcome = await receive(archive, body, limit);
      if (outcome.ok) received = outcome.value.size;
      return outcome;
    },
    convert: async (options: ConvertOptions): Promise<Outcome<ConvertedBundle>> => {
      try {
        await mkdir(files, { mode: 0o700 });
        const paths = await unpackArchive(archive, received, files);
        return { ok: true, value: await convertFolder(files, paths, options, generator) };
      } catch (error) {
        return refusal(error, files);
      }
    },
    remove: () => rm(folder, { recursive: true, force: true }),
  };
}

export function fsImporter(dataDir: string, version: string, limit = archiveBytes): Importer {
  return {
    archiveBytes: limit,
    open: async () => {
      const folder = join(dataDir, 'staging', `${prefix}${randomBytes(8).toString('hex')}`);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      return workspace(folder, limit, `beetle-design ${version} (import)`);
    },
  };
}

/** Removes import folders a crash left behind; run once at start, before any import. */
export async function sweepImports(dataDir: string): Promise<void> {
  const staging = join(dataDir, 'staging');
  const names = await readdir(staging).catch(() => [] as string[]);
  for (const name of names.filter((n) => n.startsWith(prefix)))
    await rm(join(staging, name), { recursive: true, force: true });
}
