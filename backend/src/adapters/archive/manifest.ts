/* The installation archive's layout and its manifest.json, which comes first so a restore can
   refuse an archive before writing anything. Shared by backup.ts and restore.ts. */
import type { DatabaseSync } from 'node:sqlite';
import { TarDamaged } from './tar.js';

export const archiveFormat = 1;
export const manifestPath = 'manifest.json';
export const databaseEntry = 'backend/design.sqlite';
/** The sample's markers: without them a restore would install a removed sample again. */
export const markerEntries = ['backend/sample-installed', 'backend/sample-moved'] as const;
export const maxManifestBytes = 64 * 1024;
export const maxMarkerBytes = 4096;

export const blobEntry = (sha: string) => `blobs/sha256/${sha.slice(0, 2)}/${sha.slice(2, 4)}/${sha}`;
const blobPattern = /^blobs\/sha256\/([0-9a-f]{2})\/([0-9a-f]{2})\/([0-9a-f]{64})$/;

/** The blob a path names, when it is a blob's own path; else undefined. */
export function blobOf(path: string): string | undefined {
  const match = blobPattern.exec(path);
  const sha = match?.[3];
  return sha && sha.startsWith(`${match[1]}${match[2]}`) ? sha : undefined;
}

/** Refused before anything was written: a setting, the schema or the volume (exit 2). */
export class Refused extends Error {}

export interface Counts {
  projects: number;
  revisions: number;
  reviews: number;
  blobs: number;
}

export interface Manifest {
  format: typeof archiveFormat;
  release: string;
  schema: number;
  createdAt: string;
  counts: Counts;
  bytes: { database: number; blobs: number };
  database: { sha256: string };
}

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function checkCounts(value: unknown): value is Counts {
  return isObject(value) && ['projects', 'revisions', 'reviews', 'blobs'].every((k) => count(value[k]));
}

function checkBytes(value: unknown): value is Manifest['bytes'] {
  return isObject(value) && count(value.database) && count(value.blobs);
}

function checkFields(value: Record<string, unknown>): boolean {
  const database = value.database;
  return (
    typeof value.release === 'string' &&
    value.release.length <= 64 &&
    count(value.schema) &&
    typeof value.createdAt === 'string' &&
    checkCounts(value.counts) &&
    checkBytes(value.bytes) &&
    isObject(database) &&
    typeof database.sha256 === 'string' &&
    /^[0-9a-f]{64}$/.test(database.sha256)
  );
}

/** The manifest, checked field by field; a newer format is refused, anything malformed is damaged. */
export function parseManifest(bytes: Buffer): Manifest {
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new TarDamaged('manifest.json is not JSON');
  }
  if (!isObject(value)) throw new TarDamaged('manifest.json is not an object');
  if (value.format !== archiveFormat)
    throw new Refused(`The archive's format is ${String(value.format)}; this release reads format ${archiveFormat}.`);
  if (!checkFields(value)) throw new TarDamaged('manifest.json is missing a field or has a wrong one');
  return value as unknown as Manifest;
}

/** The schema version a SQLite file records. */
export function userVersion(db: DatabaseSync): number {
  return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

const tableExists = (db: DatabaseSync, table: string) =>
  db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(table) !== undefined;

const rows = (db: DatabaseSync, table: string) =>
  tableExists(db, table) ? Number((db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n) : 0;

/** What a database holds, as the manifest records it; a table an older schema lacks counts 0. */
export function countsOf(db: DatabaseSync): Counts & { blobBytes: number } {
  const blobBytes = tableExists(db, 'blobs')
    ? Number((db.prepare('SELECT coalesce(sum(size), 0) AS n FROM blobs').get() as { n: number }).n)
    : 0;
  return {
    projects: rows(db, 'projects'),
    revisions: rows(db, 'revisions'),
    reviews: rows(db, 'reviews'),
    blobs: rows(db, 'blobs'),
    blobBytes,
  };
}

export interface BlobRow {
  sha256: string;
  size: number;
}

/** Every blob the database names, one row at a time. */
export function blobRows(db: DatabaseSync): Iterable<BlobRow> {
  if (!tableExists(db, 'blobs')) return [];
  return db.prepare('SELECT sha256, size FROM blobs ORDER BY sha256').iterate() as Iterable<BlobRow>;
}
