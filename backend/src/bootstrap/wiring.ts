/* Builds the server from a migrated database and the data folder; shared by main and tests. */
import type { DatabaseSync } from 'node:sqlite';
import { buildServer } from '../adapters/http/server.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../adapters/images/sharp-images.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { sqlitePushTokens } from '../adapters/sqlite/push-tokens.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import { sqliteOidcOwner, type OidcOwnerStore } from '../adapters/sqlite/oidc-owner.js';
import { oidcClient, type OidcSettings, type OidcClient } from '../adapters/http/session/oidc-client.js';
import { sqliteSessionStore } from '../adapters/sqlite/session-store.js';
import { sqliteViewerStore } from '../adapters/sqlite/viewer-store.js';
import { sqliteReviewStore } from '../adapters/sqlite/review-store.js';
import { sqliteProjectRemoval } from '../adapters/sqlite/project-removal.js';
import { schemaVersion } from '../adapters/sqlite/migrations.js';
import { fsImporter } from '../adapters/imports/fs-importer.js';
import { memoryState } from '../adapters/transient/memory-state.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { TransientState } from '../ports/transient-state.js';
import type { Images, Rasters } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';
import { systemRuntime } from './runtime.js';

export interface Wiring {
  db: DatabaseSync;
  dataDir: string;
  /** Where committed blobs go; the data volume by default (`bootstrap/blob-store.ts` chooses). */
  blobs?: BlobStore;
  /** Pending sign-ins and rate limits; process memory by default (`bootstrap/transient-state.ts` chooses). */
  transient?: TransientState;
  version: string;
  allowedHosts: readonly string[];
  runtime?: Runtime;
  images?: Images;
  rasters?: Rasters;
  /** The address people open; defaults to http:// and the first allowed host. */
  origin?: URL;
  access?: 'local' | 'network';
  oidc?: OidcSettings;
  loginClient?: OidcClient;
  /** The most bytes one imported archive may have; tests lower it. */
  archiveBytes?: number;
}

/** Network sign-in, when the installation is on the network and has an issuer. */
const oidcLogin = (options: Wiring, owner: OidcOwnerStore) =>
  options.access === 'network' &&
  options.oidc && {
    client: options.loginClient ?? oidcClient(options.oidc),
    ownerEmail: options.oidc.ownerEmail,
    provider: options.oidc.issuer.host,
    sessionKey: JSON.stringify([options.oidc.issuer.href, options.oidc.clientId]),
    owns: owner.owns,
    owned: owner.owned,
    rememberOwner: owner.remember,
  };

/** The blob store the entry point chose, else the data volume. */
const blobsOf = (options: Wiring) => options.blobs ?? fsBlobStore(options.dataDir);

/** The state the entry point chose for pending sign-ins and rate limits, else process memory. */
const transientOf = (options: Wiring, runtime: Runtime) =>
  options.transient ?? memoryState(() => runtime.now().getTime());

export function wire(options: Wiring) {
  const runtime = options.runtime ?? systemRuntime;
  const sharp = sharpImages();
  const owner = sqliteOidcOwner(options.db);
  const oidc = oidcLogin(options, owner);
  return buildServer({
    session: {
      store: sqliteSessionStore(options.db),
      origin: options.origin ?? new URL(`http://${options.allowedHosts[0] ?? '127.0.0.1'}`),
      access: options.access ?? 'local',
      owner: owner.owner,
      viewers: sqliteViewerStore(options.db),
      transient: transientOf(options, runtime),
      ...(oidc && { oidc }),
      now: () => runtime.now(),
      newId: () => runtime.newId(),
    },
    store: sqliteProjectStore(options.db),
    version: options.version,
    schema: schemaVersion,
    allowedHosts: options.allowedHosts,
    tokens: sqlitePushTokens(options.db),
    reviews: sqliteReviewStore(options.db),
    removal: sqliteProjectRemoval(options.db),
    importer: fsImporter(options.dataDir, options.version, options.archiveBytes),
    rasters: options.rasters ?? sharp,
    ...(oidc && options.oidc && { provider: { issuer: options.oidc.issuer, clientId: options.oidc.clientId } }),
    uploads: {
      uploads: sqliteUploadStore(options.db),
      blobs: blobsOf(options),
      images: options.images ?? sharp,
      runtime,
      jobs: new Map(),
    },
  });
}
