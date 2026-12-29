/* Restores an installation archive (backup.ts) onto an empty data volume. Reads manifest.json
   first and refuses a newer or too old schema before writing anything; writes every entry to a work folder
   under staging/, checks every hash, the counts and the database, and only then moves the blobs,
   the markers and last the database into place. A failure removes the work folder: nothing is kept. */
import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import {
  blobOf,
  blobRows,
  countsOf,
  databaseEntry,
  manifestPath,
  markerEntries,
  maxManifestBytes,
  maxMarkerBytes,
  parseManifest,
  Refused,
  userVersion,
  type Manifest,
} from './manifest.js';
import { maxEntryBytes, readTar, TarDamaged, type TarEntry } from './tar.js';

export interface RestoreOptions {
  dataDir: string;
  /** This release's schema: an archive from a newer release is refused. */
  schemaVersion: number;
  /** The oldest schema this release opens, and why an archive of an older one is refused. */
  baseVersion: number;
  olderSchema(found: number): string;
}

/** Hard bounds before the manifest is read; afterwards the manifest's own totals bound the rest. */
const firstLimits = { entries: 1, entryBytes: maxManifestBytes, totalBytes: maxManifestBytes };
const maxBlobs = 10_000_000;

/** The first file found under `folder`, walking at most `budget` entries; undefined when none. */
async function firstFile(folder: string, budget = { left: 1_000_000 }): Promise<string | undefined> {
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    if (--budget.left < 0) return join(folder, entry.name);
    const path = join(folder, entry.name);
    if (!entry.isDirectory()) return path;
    const found = await firstFile(path, budget);
    if (found) return found;
  }
  return undefined;
}

/** Refuses a volume that holds a database, a marker or any blob. staging/ may hold anything. */
async function checkEmpty(dataDir: string): Promise<void> {
  for (const folder of ['backend', 'blobs']) {
    const found = await firstFile(join(dataDir, folder));
    if (found)
      throw new Refused(
        `The data volume is not empty (${found}); restore only onto an empty volume (a new volume or BEETLE_DESIGN_INSTANCE).`,
      );
  }
}

/** Writes one entry under the work folder and answers its SHA-256. */
async function save(work: string, entry: TarEntry): Promise<string> {
  const target = join(work, entry.path);
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const hash = createHash('sha256');
  await pipeline(
    entry.body,
    async function* (source: AsyncIterable<Buffer>) {
      for await (const chunk of source) {
        hash.update(chunk);
        yield chunk;
      }
    },
    createWriteStream(target, { flags: 'wx', mode: 0o600 }),
  );
  return hash.digest('hex');
}

async function readManifest(entries: AsyncIterator<TarEntry>, options: RestoreOptions): Promise<Manifest> {
  const { schemaVersion } = options;
  const first = await entries.next();
  if (first.done || first.value.path !== manifestPath)
    throw new TarDamaged('the archive does not start with manifest.json');
  const parts: Buffer[] = [];
  for await (const part of first.value.body) parts.push(part);
  const manifest = parseManifest(Buffer.concat(parts));
  if (manifest.schema > schemaVersion)
    throw new Refused(
      `schema_newer: the archive is at schema ${manifest.schema}, this release knows ${schemaVersion}; restore it with release ${manifest.release}'s image.`,
    );
  if (manifest.schema < options.baseVersion) throw new Refused(options.olderSchema(manifest.schema));
  return manifest;
}

interface Seen {
  database: boolean;
  markers: Set<string>;
  blobs: Set<string>;
  blobBytes: number;
}

async function takeDatabase(work: string, entry: TarEntry, manifest: Manifest, seen: Seen): Promise<void> {
  if (entry.size !== manifest.bytes.database || (await save(work, entry)) !== manifest.database.sha256)
    throw new TarDamaged('the database does not match the SHA-256 in manifest.json');
  seen.database = true;
}

async function takeMarker(work: string, entry: TarEntry, seen: Seen): Promise<void> {
  if (entry.size > maxMarkerBytes) throw new TarDamaged(`${entry.path} is too large`);
  await save(work, entry);
  seen.markers.add(entry.path);
}

async function takeBlob(work: string, entry: TarEntry, sha: string, seen: Seen): Promise<void> {
  if ((await save(work, entry)) !== sha) throw new TarDamaged(`blob ${sha} does not match its hash`);
  seen.blobs.add(sha);
  seen.blobBytes += entry.size;
}

/** Checks one entry against the manifest and its own name, and saves it; each path once. */
async function take(work: string, entry: TarEntry, manifest: Manifest, seen: Seen): Promise<void> {
  const sha = blobOf(entry.path);
  const marker = (markerEntries as readonly string[]).includes(entry.path);
  if (entry.path === databaseEntry && !seen.database) return takeDatabase(work, entry, manifest, seen);
  if (marker && !seen.markers.has(entry.path)) return takeMarker(work, entry, seen);
  if (sha && !seen.blobs.has(sha)) return takeBlob(work, entry, sha, seen);
  throw new TarDamaged(`unexpected or repeated entry ${entry.path}`);
}

/** The restored database: intact, at the manifest's schema, with the counts it records and every
    blob it names present at its recorded size. */
function checkDatabase(path: string, manifest: Manifest, seen: Seen): void {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const check = db.prepare('PRAGMA quick_check').get() as { quick_check: string };
    if (check.quick_check !== 'ok') throw new TarDamaged(`the database fails its check: ${check.quick_check}`);
    if (userVersion(db) !== manifest.schema) throw new TarDamaged('the database schema differs from manifest.json');
    const { blobBytes, ...counts } = countsOf(db);
    if (JSON.stringify(counts) !== JSON.stringify(manifest.counts) || blobBytes !== manifest.bytes.blobs)
      throw new TarDamaged('the database counts differ from manifest.json');
    for (const row of blobRows(db))
      if (!seen.blobs.has(row.sha256)) throw new TarDamaged(`blob ${row.sha256} is missing from the archive`);
  } finally {
    db.close();
  }
}

function checkComplete(manifest: Manifest, seen: Seen): void {
  if (!seen.database) throw new TarDamaged('the archive holds no database');
  if (seen.blobs.size !== manifest.counts.blobs || seen.blobBytes !== manifest.bytes.blobs)
    throw new TarDamaged('the archive holds other blobs than manifest.json counts');
}

/** Moves the checked work folder into place: blobs, then markers, then the database. */
async function install(work: string, dataDir: string, seen: Seen): Promise<void> {
  if (seen.blobs.size > 0) {
    // checkEmpty found no file under blobs/, so whatever is there is empty folders.
    await rm(join(dataDir, 'blobs', 'sha256'), { recursive: true, force: true });
    await rename(join(work, 'blobs', 'sha256'), join(dataDir, 'blobs', 'sha256'));
  }
  for (const marker of seen.markers) await rename(join(work, marker), join(dataDir, marker));
  await rename(join(work, databaseEntry), join(dataDir, databaseEntry));
}

/** Restores `input` onto the empty volume at `dataDir`. Throws `Refused` (nothing written) for a
    non-empty volume or a schema this release does not open, `TarDamaged` for an archive that fails any check. */
export async function restoreBackup(options: RestoreOptions, input: AsyncIterable<Buffer | string>): Promise<Manifest> {
  const { dataDir } = options;
  await checkEmpty(dataDir);
  for (const folder of ['backend', 'blobs', 'staging'])
    await mkdir(join(dataDir, folder), { recursive: true, mode: 0o700 });
  const work = join(dataDir, 'staging', `restore-${randomBytes(8).toString('hex')}`);
  const limits = { ...firstLimits };
  const entries = readTar(input, limits)[Symbol.asyncIterator]();
  try {
    const manifest = await readManifest(entries, options);
    if (manifest.counts.blobs > maxBlobs) throw new TarDamaged(`manifest.json counts over ${maxBlobs} blobs`);
    // The reader holds the same object: from here the manifest's totals bound the archive.
    Object.assign(limits, {
      entries: 2 + markerEntries.length + manifest.counts.blobs,
      entryBytes: maxEntryBytes,
      totalBytes: maxManifestBytes + manifest.bytes.database + manifest.bytes.blobs + maxMarkerBytes * 2,
    });
    await mkdir(work, { mode: 0o700 });
    const seen: Seen = { database: false, markers: new Set(), blobs: new Set(), blobBytes: 0 };
    for (let next = await entries.next(); !next.done; next = await entries.next())
      await take(work, next.value, manifest, seen);
    checkComplete(manifest, seen);
    checkDatabase(join(work, databaseEntry), manifest, seen);
    await install(work, dataDir, seen);
    return manifest;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
