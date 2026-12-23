/* The installation's durable metadata behind its ports: SQLite on the data volume by default, or
   the PostgreSQL that BEETLE_DESIGN_POSTGRES_URL names. Both answer the same contracts. */
import type { DatabaseSync } from 'node:sqlite';
import type pg from 'pg';
import { postgresBlobList } from '../adapters/postgres/blob-list.js';
import { postgresDesignReviewStore } from '../adapters/postgres/design-review-store.js';
import { postgresDesignStore } from '../adapters/postgres/design-store.js';
import { schemaVersion as postgresSchema } from '../adapters/postgres/migrations.js';
import { postgresOidcOwner } from '../adapters/postgres/oidc-owner.js';
import { postgresProjectRemoval } from '../adapters/postgres/project-removal.js';
import { postgresProjectStore } from '../adapters/postgres/project-store.js';
import { postgresPushTokens } from '../adapters/postgres/push-tokens.js';
import { postgresReviewStore } from '../adapters/postgres/review-store.js';
import { postgresSessionStore } from '../adapters/postgres/session-store.js';
import { postgresUnusedBlobs } from '../adapters/postgres/unused-blobs.js';
import { postgresUploadStore } from '../adapters/postgres/upload-store.js';
import { postgresViewerStore } from '../adapters/postgres/viewer-store.js';
import { sqliteBlobList, type BlobList } from '../adapters/sqlite/blob-list.js';
import { sqliteDesignReviewStore } from '../adapters/sqlite/design-review-store.js';
import { sqliteDesignStore } from '../adapters/sqlite/design-store.js';
import { schemaVersion as sqliteSchema } from '../adapters/sqlite/migrations.js';
import { sqliteOidcOwner, type OidcOwnerStore } from '../adapters/sqlite/oidc-owner.js';
import { sqliteProjectRemoval } from '../adapters/sqlite/project-removal.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { sqlitePushTokens } from '../adapters/sqlite/push-tokens.js';
import { sqliteReviewStore } from '../adapters/sqlite/review-store.js';
import { sqliteSessionStore } from '../adapters/sqlite/session-store.js';
import { sqliteUnusedBlobs } from '../adapters/sqlite/unused-blobs.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import { sqliteViewerStore } from '../adapters/sqlite/viewer-store.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import type { DesignStore } from '../ports/design-store.js';
import type { ProjectRemoval } from '../ports/project-removal.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { ManagedPushTokens } from '../ports/push-tokens.js';
import type { ReviewStore } from '../ports/review-store.js';
import type { SessionStore } from '../ports/sessions.js';
import type { UnusedBlobRecords } from '../ports/unused-blobs.js';
import type { UploadStore } from '../ports/upload-store.js';
import type { ViewerStore } from '../ports/viewers.js';

export interface DataStores {
  /** `sqlite` or `postgres`, with the schema version this release migrates it to. */
  kind: 'sqlite' | 'postgres';
  schema: number;
  projects: ProjectStore;
  designs: DesignStore;
  designReviews: DesignReviewStore;
  uploads: UploadStore;
  tokens: ManagedPushTokens;
  reviews: ReviewStore;
  removal: ProjectRemoval;
  sessions: SessionStore;
  viewers: ViewerStore;
  owner: OidcOwnerStore;
  blobList: BlobList;
  unusedBlobs: UnusedBlobRecords;
  close(): Promise<void>;
}

export function sqliteStores(db: DatabaseSync): DataStores {
  return {
    kind: 'sqlite',
    schema: sqliteSchema,
    projects: sqliteProjectStore(db),
    designs: sqliteDesignStore(db),
    designReviews: sqliteDesignReviewStore(db),
    uploads: sqliteUploadStore(db),
    tokens: sqlitePushTokens(db),
    reviews: sqliteReviewStore(db),
    removal: sqliteProjectRemoval(db),
    sessions: sqliteSessionStore(db),
    viewers: sqliteViewerStore(db),
    owner: sqliteOidcOwner(db),
    blobList: sqliteBlobList(db),
    unusedBlobs: sqliteUnusedBlobs(db),
    close: async () => db.close(),
  };
}

export function postgresStores(pool: pg.Pool): DataStores {
  return {
    kind: 'postgres',
    schema: postgresSchema,
    projects: postgresProjectStore(pool),
    designs: postgresDesignStore(pool),
    designReviews: postgresDesignReviewStore(pool),
    uploads: postgresUploadStore(pool),
    tokens: postgresPushTokens(pool),
    reviews: postgresReviewStore(pool),
    removal: postgresProjectRemoval(pool),
    sessions: postgresSessionStore(pool),
    viewers: postgresViewerStore(pool),
    owner: postgresOidcOwner(pool),
    blobList: postgresBlobList(pool),
    unusedBlobs: postgresUnusedBlobs(pool),
    close: () => pool.end(),
  };
}
