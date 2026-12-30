/* The schema: the tables of version 25, and the numbered forward steps after it. A released step is
   never edited; a new one is appended to `laterSteps`. `PRAGMA user_version` records the version. */

/** The version `createSchema` makes, which release 0.95.0 reached; an older database is refused. */
export const baseVersion = 25;

export const createSchema = `CREATE TABLE organisations (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
     created_at TEXT NOT NULL
   ) STRICT;
   -- A project is screenshots (pushed revisions) or a design (HTML and CSS files).
   CREATE TABLE projects (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
     created_at TEXT NOT NULL,
     kind TEXT NOT NULL DEFAULT 'screenshots' CHECK (kind IN ('screenshots', 'design')),
     organisation_id TEXT REFERENCES organisations(id)
   ) STRICT;
   CREATE TABLE blobs (
     sha256 TEXT PRIMARY KEY,
     size INTEGER NOT NULL CHECK (size > 0),
     created_at TEXT NOT NULL
   ) STRICT;
   -- 'checking': an open upload's images are being checked, so expiry leaves it alone; cleared at start.
   CREATE TABLE uploads (
     id TEXT PRIMARY KEY,
     state TEXT NOT NULL CHECK (state IN ('open', 'sealed', 'refused')),
     project TEXT,
     reason TEXT,
     created_at TEXT NOT NULL,
     revision_id TEXT REFERENCES revisions(id),
     product_name TEXT,
     revision_label TEXT,
     checking INTEGER NOT NULL DEFAULT 0 CHECK (checking IN (0, 1)),
     design_version TEXT,
     organisation_id TEXT
   ) STRICT;
   CREATE INDEX uploads_by_state ON uploads(state, created_at);
   CREATE TABLE upload_files (
     upload_id TEXT NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
     path TEXT NOT NULL,
     size INTEGER NOT NULL,
     sha256 TEXT NOT NULL,
     PRIMARY KEY (upload_id, path)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX upload_files_by_sha256 ON upload_files(sha256);
   CREATE TABLE revisions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES projects(id),
     upload_id TEXT NOT NULL UNIQUE REFERENCES uploads(id),
     label TEXT NOT NULL,
     manifest_sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     summary TEXT NOT NULL,
     created_at TEXT NOT NULL,
     design_version TEXT,
     cleared_at TEXT
   ) STRICT;
   CREATE INDEX revisions_by_project ON revisions(project_id, created_at);
   CREATE INDEX revisions_by_manifest ON revisions(manifest_sha256);
   CREATE TABLE revision_files (
     revision_id TEXT NOT NULL REFERENCES revisions(id),
     path TEXT NOT NULL,
     sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     PRIMARY KEY (revision_id, path)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX revision_files_by_sha256 ON revision_files(sha256);
   CREATE TABLE images (
     sha256 TEXT PRIMARY KEY REFERENCES blobs(sha256),
     width INTEGER NOT NULL CHECK (width > 0),
     height INTEGER NOT NULL CHECK (height > 0),
     thumbnail_sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     thumbnail_width INTEGER NOT NULL CHECK (thumbnail_width > 0),
     thumbnail_height INTEGER NOT NULL CHECK (thumbnail_height > 0),
     created_at TEXT NOT NULL
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX images_by_thumbnail ON images(thumbnail_sha256);
   -- Browser sessions and one-time pairing codes; only hashes are stored.
   CREATE TABLE sessions (
     id TEXT PRIMARY KEY,
     token_hash TEXT NOT NULL UNIQUE,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     account TEXT,
     browser TEXT,
     address TEXT
   ) STRICT;
   CREATE INDEX sessions_by_expiry ON sessions(expires_at);
   CREATE INDEX sessions_by_account ON sessions(account, expires_at);
   CREATE TABLE pairing_codes (
     hash TEXT PRIMARY KEY,
     expires_at TEXT NOT NULL
   ) STRICT, WITHOUT ROWID;
   -- One review per project (review.json), versioned for If-Match.
   CREATE TABLE reviews (
     project_id TEXT PRIMARY KEY REFERENCES projects(id),
     version INTEGER NOT NULL CHECK (version > 0),
     body TEXT NOT NULL,
     updated_at TEXT NOT NULL
   ) STRICT, WITHOUT ROWID;
   -- A design's versions, each the full list of path to blob; a named one has a name and a message.
   CREATE TABLE design_versions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES projects(id),
     seq INTEGER NOT NULL CHECK (seq > 0),
     name TEXT,
     message TEXT,
     created_at TEXT NOT NULL,
     created_by TEXT NOT NULL,
     UNIQUE (project_id, seq),
     UNIQUE (project_id, name)
   ) STRICT;
   CREATE TABLE design_version_files (
     version_id TEXT NOT NULL REFERENCES design_versions(id),
     path TEXT NOT NULL,
     sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     PRIMARY KEY (version_id, path)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX design_version_files_by_sha256 ON design_version_files(sha256);
   -- Comments and decisions on designs, one row per item holding it as JSON; one decision per screen.
   CREATE TABLE design_comments (
     project_id TEXT NOT NULL REFERENCES projects(id),
     id TEXT NOT NULL,
     screen TEXT NOT NULL,
     created_at TEXT NOT NULL,
     body TEXT NOT NULL,
     direction TEXT,
     PRIMARY KEY (project_id, id)
   ) STRICT;
   CREATE TABLE design_decisions (
     project_id TEXT NOT NULL REFERENCES projects(id),
     screen TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, screen)
   ) STRICT;
   -- The approvals of components and Stylesheet pages, beside those of states.
   CREATE TABLE design_part_approvals (
     project_id TEXT NOT NULL REFERENCES projects(id),
     part TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, part)
   ) STRICT;
   -- Content values that break a screen, sorted once into bug, expected or never.
   CREATE TABLE design_sorted (
     project_id TEXT NOT NULL REFERENCES projects(id),
     id TEXT NOT NULL,
     screen TEXT NOT NULL,
     field TEXT NOT NULL,
     problem TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, id),
     UNIQUE (project_id, screen, field, problem)
   ) STRICT;
   -- The results kept for a design (ports/result-store.ts).
   CREATE TABLE design_results (
     project_id TEXT NOT NULL REFERENCES projects(id),
     name TEXT NOT NULL,
     browser TEXT NOT NULL,
     body TEXT NOT NULL,
     bytes INTEGER NOT NULL,
     used_at TEXT NOT NULL,
     PRIMARY KEY (project_id, name)
   ) STRICT;
   CREATE INDEX design_results_by_use ON design_results(project_id, used_at);
   -- Directions: named alternatives to a design, as the files each checkpoint of one had changed since
   -- the design version it started from (a null hash: deleted).
   CREATE TABLE directions (
     project_id TEXT NOT NULL REFERENCES projects(id),
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
     sentence TEXT NOT NULL CHECK (length(sentence) BETWEEN 1 AND 160),
     state TEXT NOT NULL CHECK (state IN ('open', 'used', 'closed')),
     base_version TEXT NOT NULL REFERENCES design_versions(id),
     used_version TEXT REFERENCES design_versions(id),
     created_at TEXT NOT NULL,
     created_by TEXT NOT NULL,
     closed_at TEXT,
     closed_by TEXT,
     closed_for TEXT,
     differs TEXT NOT NULL
   ) STRICT;
   CREATE INDEX directions_by_project ON directions(project_id, state);
   CREATE TABLE direction_versions (
     id TEXT PRIMARY KEY,
     direction_id TEXT NOT NULL REFERENCES directions(id),
     seq INTEGER NOT NULL CHECK (seq > 0),
     message TEXT,
     created_at TEXT NOT NULL,
     created_by TEXT NOT NULL,
     UNIQUE (direction_id, seq)
   ) STRICT;
   CREATE TABLE direction_files (
     version_id TEXT NOT NULL REFERENCES direction_versions(id),
     path TEXT NOT NULL,
     sha256 TEXT REFERENCES blobs(sha256),
     PRIMARY KEY (version_id, path)
   ) STRICT;
   CREATE INDEX direction_files_by_sha256 ON direction_files(sha256);
   -- People, their roles on organisations and projects, and the audit list.
   CREATE TABLE users (
     actor TEXT PRIMARY KEY,
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL,
     name TEXT,
     email TEXT,
     role TEXT CHECK (role IN ('owner', 'admin')),
     blocked INTEGER NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
     created_at TEXT NOT NULL,
     signed_in_at TEXT,
     verified INTEGER NOT NULL DEFAULT 1 CHECK (verified IN (0, 1)),
     UNIQUE (issuer, subject)
   ) STRICT;
   CREATE UNIQUE INDEX users_one_owner ON users(role) WHERE role = 'owner';
   CREATE TABLE grants (
     holder TEXT NOT NULL,
     project TEXT NOT NULL,
     role TEXT NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer', 'none')),
     PRIMARY KEY (holder, project)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE organisation_grants (
     holder TEXT NOT NULL,
     organisation TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
     role TEXT NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer')),
     PRIMARY KEY (holder, organisation)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE audit_events (
     id TEXT PRIMARY KEY,
     at TEXT NOT NULL,
     kind TEXT NOT NULL,
     action TEXT NOT NULL,
     actor TEXT,
     target TEXT,
     project TEXT,
     address TEXT,
     outcome TEXT NOT NULL CHECK (outcome IN ('ok', 'refused')),
     detail TEXT,
     repeat_key TEXT,
     count INTEGER NOT NULL CHECK (count > 0),
     owner TEXT
   ) STRICT;
   CREATE INDEX audit_events_by_time ON audit_events(at, id);
   CREATE INDEX audit_events_by_actor ON audit_events(actor, at);
   CREATE INDEX audit_events_by_kind ON audit_events(kind, at);
   CREATE INDEX audit_events_by_repeat ON audit_events(repeat_key, at);
   -- Personal access tokens. 'owner' is NULL for the Owner, who may not have signed in yet.
   CREATE TABLE tokens (
     id TEXT PRIMARY KEY,
     owner TEXT,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
     how TEXT NOT NULL CHECK (how IN ('created', 'mcp', 'migrated')),
     hash TEXT NOT NULL UNIQUE,
     hint TEXT,
     permissions TEXT NOT NULL,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     last_used_at TEXT,
     revoked_at TEXT,
     expiry_recorded INTEGER NOT NULL DEFAULT 0 CHECK (expiry_recorded IN (0, 1))
   ) STRICT;
   CREATE INDEX tokens_by_owner ON tokens(owner, created_at);
   CREATE INDEX tokens_by_created ON tokens(created_at, id);
   -- Service accounts, and the verified but unregistered machines seen. A deleted account stays to
   -- name what it did; only a live one holds its issuer and subject.
   CREATE TABLE service_accounts (
     id TEXT PRIMARY KEY,
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
     client_id TEXT CHECK (length(client_id) BETWEEN 1 AND 200),
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
     permissions TEXT NOT NULL,
     disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
     created_at TEXT NOT NULL,
     last_used_at TEXT,
     deleted_at TEXT,
     organisations TEXT
   ) STRICT;
   CREATE UNIQUE INDEX service_accounts_live ON service_accounts(issuer, subject) WHERE deleted_at IS NULL;
   CREATE TABLE seen_machines (
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL,
     client_id TEXT,
     refused INTEGER NOT NULL CHECK (refused > 0),
     first_seen_at TEXT NOT NULL,
     last_seen_at TEXT NOT NULL,
     PRIMARY KEY (issuer, subject)
   ) STRICT;
   -- MCP sign-in: registered clients, and authorizations waiting for a person, holding a one-time
   -- code (its hash only) or naming the token the code made.
   CREATE TABLE oauth_clients (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
     redirect_uris TEXT NOT NULL,
     address TEXT NOT NULL,
     created_at TEXT NOT NULL,
     used_until TEXT
   ) STRICT;
   CREATE TABLE oauth_authorizations (
     id TEXT PRIMARY KEY,
     client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
     redirect_uri TEXT NOT NULL,
     state TEXT,
     code_challenge TEXT NOT NULL,
     resource TEXT NOT NULL,
     address TEXT NOT NULL,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     code_hash TEXT UNIQUE,
     actor TEXT,
     owner TEXT,
     permissions TEXT,
     token_id TEXT
   ) STRICT;
   CREATE INDEX oauth_authorizations_by_client ON oauth_authorizations(client_id);
   CREATE INDEX oauth_authorizations_by_expiry ON oauth_authorizations(expires_at);
   -- Which screenshots are kept; a new installation clears old ones.
   CREATE TABLE installation_settings (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     screenshots TEXT NOT NULL CHECK (screenshots IN ('newest', 'all'))
   ) STRICT;
   -- What comparing an approved screenshot with a newer one found, by the two files' hashes.
   CREATE TABLE shot_verdicts (
     before_sha256 TEXT NOT NULL,
     after_sha256 TEXT NOT NULL,
     verdict TEXT NOT NULL CHECK (verdict IN ('same', 'differs', 'unreadable')),
     compared_at TEXT NOT NULL,
     PRIMARY KEY (before_sha256, after_sha256)
   ) STRICT, WITHOUT ROWID;
   INSERT INTO organisations (id, name, created_at)
     VALUES (lower(hex(randomblob(16))), 'My organisation', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
   INSERT INTO installation_settings (id, screenshots) VALUES (1, 'newest');`;

/** The steps after `baseVersion`, one per version, run on old and new databases alike. */
export const laterSteps: readonly string[] = [
  // 26: a project's settings; a removed person.
  `ALTER TABLE projects ADD COLUMN largest_text INTEGER NOT NULL DEFAULT 200 CHECK (largest_text IN (100, 130, 150, 200));
   ALTER TABLE users ADD COLUMN removed INTEGER NOT NULL DEFAULT 0 CHECK (removed IN (0, 1));`,
];

export const schemaVersion = baseVersion + laterSteps.length;

/** Why a database from before `baseVersion` is refused, by every entry that finds one. */
export const olderSchema = (found: number) =>
  `schema_older: the database is at schema ${found}, from a release before 0.95.0; open it once with release 0.95.0, then update.`;
