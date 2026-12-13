/* Builds the server from a migrated database and the data folder; shared by main and tests. */
import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { buildServer } from '../adapters/http/server.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../adapters/images/sharp-images.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { sqlitePushTokens } from '../adapters/sqlite/push-tokens.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import { sqliteSessionStore } from '../adapters/sqlite/session-store.js';
import { sqliteReviewStore } from '../adapters/sqlite/review-store.js';
import { schemaVersion } from '../adapters/sqlite/migrations.js';
import type { Images } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';

export interface Wiring {
  db: DatabaseSync;
  dataDir: string;
  version: string;
  allowedHosts: readonly string[];
  runtime?: Runtime;
  images?: Images;
  /** The address people open; defaults to http:// and the first allowed host. */
  origin?: URL;
  access?: 'local' | 'network';
}

export const systemRuntime: Runtime = {
  now: () => new Date(),
  newId: () => randomBytes(16).toString('hex'),
  report: (context, error) => console.error(`${context}:`, error),
};

export function wire(options: Wiring) {
  const runtime = options.runtime ?? systemRuntime;
  return buildServer({
    session: {
      store: sqliteSessionStore(options.db),
      origin: options.origin ?? new URL(`http://${options.allowedHosts[0] ?? '127.0.0.1'}`),
      access: options.access ?? 'local',
      now: () => runtime.now(),
      newId: () => runtime.newId(),
    },
    store: sqliteProjectStore(options.db),
    version: options.version,
    schema: schemaVersion,
    allowedHosts: options.allowedHosts,
    tokens: sqlitePushTokens(options.db),
    reviews: sqliteReviewStore(options.db),
    uploads: {
      uploads: sqliteUploadStore(options.db),
      blobs: fsBlobStore(options.dataDir),
      images: options.images ?? sharpImages(),
      runtime,
      jobs: new Map(),
    },
  });
}
