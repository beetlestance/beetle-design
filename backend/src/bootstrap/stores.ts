/* The installation's durable metadata behind its ports: SQLite on the data volume by default, or
   the PostgreSQL that BEETLE_DESIGN_POSTGRES_URL names. Both answer the same contracts. */
import type { ResultStore } from '../ports/result-store.js';
import type { DatabaseSync } from 'node:sqlite';
import type pg from 'pg';
import { postgresVerdictStore } from '../adapters/postgres/verdict-store.js';
import { sqliteVerdictStore } from '../adapters/sqlite/verdict-store.js';
import type { VerdictStore } from '../ports/verdict-store.js';
import { postgresAccessStore } from '../adapters/postgres/access-store.js';
import { postgresScreenshotStore } from '../adapters/postgres/screenshot-store.js';
import { postgresBlobList } from '../adapters/postgres/blob-list.js';
import { postgresDesignReviewStore } from '../adapters/postgres/design-review-store.js';
import { postgresSidesStore } from '../adapters/postgres/sides-store.js';
import { postgresDesignStore } from '../adapters/postgres/design-store.js';
import { postgresDirectionStore } from '../adapters/postgres/direction-store.js';
import { postgresResultStore } from '../adapters/postgres/result-store.js';
import { schemaVersion as postgresSchema } from '../adapters/postgres/migrations.js';
import { postgresOAuth } from '../adapters/postgres/oauth.js';
import { postgresMachines } from '../adapters/postgres/machines.js';
import { postgresProjectRemoval } from '../adapters/postgres/project-removal.js';
import { postgresProjectStore } from '../adapters/postgres/project-store.js';
import { postgresTokens } from '../adapters/postgres/tokens.js';
import { postgresReviewStore } from '../adapters/postgres/review-store.js';
import { postgresSessionStore } from '../adapters/postgres/session-store.js';
import { postgresUnusedBlobs } from '../adapters/postgres/unused-blobs.js';
import { postgresUploadStore } from '../adapters/postgres/upload-store.js';
import { sqliteAccessStore } from '../adapters/sqlite/access-store.js';
import { sqliteScreenshotStore } from '../adapters/sqlite/screenshot-store.js';
import { sqliteBlobList, type BlobList } from '../adapters/sqlite/blob-list.js';
import { sqliteDesignReviewStore } from '../adapters/sqlite/design-review-store.js';
import { sqliteSidesStore } from '../adapters/sqlite/sides-store.js';
import { sqliteDesignStore } from '../adapters/sqlite/design-store.js';
import { sqliteDirectionStore } from '../adapters/sqlite/direction-store.js';
import { sqliteResultStore } from '../adapters/sqlite/result-store.js';
import { schemaVersion as sqliteSchema } from '../adapters/sqlite/migrations.js';
import { sqliteOAuth } from '../adapters/sqlite/oauth.js';
import { sqliteMachines } from '../adapters/sqlite/machines.js';
import { sqliteProjectRemoval } from '../adapters/sqlite/project-removal.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { sqliteTokens } from '../adapters/sqlite/tokens.js';
import { sqliteReviewStore } from '../adapters/sqlite/review-store.js';
import { sqliteSessionStore } from '../adapters/sqlite/session-store.js';
import { sqliteUnusedBlobs } from '../adapters/sqlite/unused-blobs.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import type { AccessStore } from '../ports/access.js';
import type { ScreenshotStore } from '../ports/screenshot-store.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import type { SidesStore } from '../ports/sides-store.js';
import type { DesignStore } from '../ports/design-store.js';
import type { DirectionStore } from '../ports/direction-store.js';
import type { MachineStore } from '../ports/machines.js';
import type { OAuthStore } from '../ports/oauth.js';
import type { ProjectRemoval } from '../ports/project-removal.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { TokenStore } from '../ports/tokens.js';
import type { ReviewStore } from '../ports/review-store.js';
import type { SessionStore } from '../ports/sessions.js';
import type { UnusedBlobRecords } from '../ports/unused-blobs.js';
import type { UploadStore } from '../ports/upload-store.js';

export interface DataStores {
  /** `sqlite` or `postgres`, with the schema version this release migrates it to. */
  kind: 'sqlite' | 'postgres';
  schema: number;
  projects: ProjectStore;
  designs: DesignStore;
  directions: DirectionStore;
  designReviews: DesignReviewStore;
  results: ResultStore;
  sides: SidesStore;
  uploads: UploadStore;
  tokens: TokenStore;
  machines: MachineStore;
  oauth: OAuthStore;
  reviews: ReviewStore;
  removal: ProjectRemoval;
  sessions: SessionStore;
  access: AccessStore;
  blobList: BlobList;
  unusedBlobs: UnusedBlobRecords;
  screenshots: ScreenshotStore;
  verdicts: VerdictStore;
  close(): Promise<void>;
}

export function sqliteStores(db: DatabaseSync): DataStores {
  return {
    kind: 'sqlite',
    schema: sqliteSchema,
    projects: sqliteProjectStore(db),
    designs: sqliteDesignStore(db),
    directions: sqliteDirectionStore(db),
    designReviews: sqliteDesignReviewStore(db),
    results: sqliteResultStore(db),
    sides: sqliteSidesStore(db),
    uploads: sqliteUploadStore(db),
    tokens: sqliteTokens(db),
    machines: sqliteMachines(db),
    oauth: sqliteOAuth(db),
    reviews: sqliteReviewStore(db),
    removal: sqliteProjectRemoval(db),
    sessions: sqliteSessionStore(db),
    access: sqliteAccessStore(db),
    blobList: sqliteBlobList(db),
    unusedBlobs: sqliteUnusedBlobs(db),
    screenshots: sqliteScreenshotStore(db),
    verdicts: sqliteVerdictStore(db),
    close: async () => db.close(),
  };
}

export function postgresStores(pool: pg.Pool): DataStores {
  return {
    kind: 'postgres',
    schema: postgresSchema,
    projects: postgresProjectStore(pool),
    designs: postgresDesignStore(pool),
    directions: postgresDirectionStore(pool),
    designReviews: postgresDesignReviewStore(pool),
    results: postgresResultStore(pool),
    sides: postgresSidesStore(pool),
    uploads: postgresUploadStore(pool),
    tokens: postgresTokens(pool),
    machines: postgresMachines(pool),
    oauth: postgresOAuth(pool),
    reviews: postgresReviewStore(pool),
    removal: postgresProjectRemoval(pool),
    sessions: postgresSessionStore(pool),
    access: postgresAccessStore(pool),
    blobList: postgresBlobList(pool),
    unusedBlobs: postgresUnusedBlobs(pool),
    screenshots: postgresScreenshotStore(pool),
    verdicts: postgresVerdictStore(pool),
    close: () => pool.end(),
  };
}
