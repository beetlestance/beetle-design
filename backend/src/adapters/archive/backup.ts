/* The backup of a default installation (SQLite and blobs on the data volume) as an uncompressed
   tar on a stream: manifest.json, a consistent snapshot of the database (`VACUUM INTO`), the
   sample's markers, then exactly the blobs the snapshot names, each checked against its hash.
   Left out: staging/ (open uploads resume or expire), Redis and memory (transient), the .env. */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Writable } from 'node:stream';
import { fileHash, fileSize } from '../blobs/staging.js';
import {
  archiveFormat,
  blobEntry,
  blobRows,
  countsOf,
  databaseEntry,
  manifestPath,
  markerEntries,
  maxMarkerBytes,
  Refused,
  userVersion,
  type Manifest,
} from './manifest.js';
import { TarWriter } from './tar.js';

export interface BackupOptions {
  dataDir: string;
  /** This release's version, recorded in the manifest. */
  release: string;
  /** This release's schema: a database from a newer release is refused. */
  schemaVersion: number;
  now?: () => Date;
}

const removalRan = 'a removal ran during the backup; run it again or stop the backend';

/** Copies the live database to `snapshot` in one read transaction; the backend may keep writing. */
function takeSnapshot(databasePath: string, snapshot: string, schemaVersion: number): void {
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    const found = userVersion(db);
    if (found > schemaVersion)
      throw new Refused(
        `schema_newer: the database is at schema ${found}, this release knows ${schemaVersion}; back it up with the release that wrote it.`,
      );
    db.exec(`VACUUM INTO '${snapshot.replaceAll("'", "''")}'`);
  } finally {
    db.close();
  }
}

const blobPath = (dataDir: string, sha: string) => join(dataDir, blobEntry(sha));

/** Reads the snapshot's schema and counts, and finds every blob it names that is not on the volume. */
async function inspect(snapshot: string, dataDir: string) {
  const db = new DatabaseSync(snapshot);
  try {
    // A plain rollback-journal file: one file to hash, restore and open read-only.
    db.exec('PRAGMA journal_mode = DELETE');
    const schema = userVersion(db);
    const counts = countsOf(db);
    let missing = 0;
    for (const row of blobRows(db)) if ((await fileSize(blobPath(dataDir, row.sha256))) !== row.size) missing++;
    return { schema, counts, missing };
  } finally {
    db.close();
  }
}

async function markers(dataDir: string): Promise<{ path: string; bytes: Buffer }[]> {
  const found: { path: string; bytes: Buffer }[] = [];
  for (const path of markerEntries) {
    const file = join(dataDir, path);
    if (!existsSync(file)) continue;
    const bytes = await readFile(file);
    if (bytes.length > maxMarkerBytes) throw new Error(`${path} is larger than ${maxMarkerBytes} bytes`);
    found.push({ path, bytes });
  }
  return found;
}

async function* checked(path: string, sha: string): AsyncIterable<Buffer> {
  const hash = createHash('sha256');
  try {
    for await (const chunk of createReadStream(path, { highWaterMark: 256 * 1024 })) {
      hash.update(chunk as Buffer);
      yield chunk as Buffer;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new Error(`blob ${sha} is gone: ${removalRan}`, { cause: error });
    throw error;
  }
  if (hash.digest('hex') !== sha) throw new Error(`blob ${sha} does not match its hash; the data volume is damaged`);
}

async function writeBlobs(writer: TarWriter, snapshot: string, dataDir: string, at: Date): Promise<void> {
  const db = new DatabaseSync(snapshot, { readOnly: true });
  try {
    for (const row of blobRows(db))
      await writer.file(blobEntry(row.sha256), row.size, checked(blobPath(dataDir, row.sha256), row.sha256), at);
  } finally {
    db.close();
  }
}

async function buildManifest(snapshot: string, options: BackupOptions, at: Date): Promise<Manifest> {
  const { schema, counts, missing } = await inspect(snapshot, options.dataDir);
  if (missing > 0) throw new Error(`${missing} blobs the snapshot names are not on the volume: ${removalRan}.`);
  const { blobBytes, ...rest } = counts;
  return {
    format: archiveFormat,
    release: options.release,
    schema,
    createdAt: at.toISOString(),
    counts: rest,
    bytes: { database: await fileSize(snapshot), blobs: blobBytes },
    database: { sha256: await fileHash(snapshot) },
  };
}

/** Writes the archive to `out`. Throws `Refused` before writing anything for no database or a
    newer schema; any other error means the output is incomplete and must not be kept. */
export async function writeBackup(options: BackupOptions, out: Writable): Promise<Manifest> {
  const databasePath = join(options.dataDir, databaseEntry);
  if (!existsSync(databasePath)) throw new Refused(`No database at ${databasePath}; nothing to back up.`);
  const staging = join(options.dataDir, 'staging');
  await mkdir(staging, { recursive: true, mode: 0o700 });
  const snapshot = join(staging, `backup-${randomBytes(8).toString('hex')}.sqlite`);
  const at = (options.now ?? (() => new Date()))();
  try {
    takeSnapshot(databasePath, snapshot, options.schemaVersion);
    const manifest = await buildManifest(snapshot, options, at);
    const writer = new TarWriter(out);
    const json = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
    await writer.file(manifestPath, json.length, [json], at);
    await writer.file(databaseEntry, manifest.bytes.database, createReadStream(snapshot), at);
    for (const marker of await markers(options.dataDir))
      await writer.file(marker.path, marker.bytes.length, [marker.bytes], at);
    await writeBlobs(writer, snapshot, options.dataDir, at);
    await writer.end();
    return manifest;
  } finally {
    for (const suffix of ['', '-journal', '-wal', '-shm']) await rm(`${snapshot}${suffix}`, { force: true });
  }
}
