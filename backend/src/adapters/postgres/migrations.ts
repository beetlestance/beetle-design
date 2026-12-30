/* PostgreSQL's schema: the tables of version 16 (SQLite's 25), and the numbered forward steps after it.
   A released step is never edited; a new one is appended to `laterSteps`, mirroring SQLite's, so the
   import (`import-sqlite.ts`) copies table for table. `beetle_design_migrations` records each version.
   Text columns use the "C" collation, ordering bytes as SQLite does, whatever the database's locale;
   times are ISO 8601 text, as in SQLite. */

/** The version `createSchema` makes, which release 0.95.0 reached; an older database is refused. */
export const baseVersion = 16;

const t = 'text COLLATE "C"';

export const createSchema = `CREATE TABLE organisations (
     id ${t} PRIMARY KEY,
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
     created_at ${t} NOT NULL
   );
   -- A project is screenshots (pushed revisions) or a design (HTML and CSS files).
   CREATE TABLE projects (
     id ${t} PRIMARY KEY,
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
     created_at ${t} NOT NULL,
     kind ${t} NOT NULL DEFAULT 'screenshots' CHECK (kind IN ('screenshots', 'design')),
     organisation_id ${t} REFERENCES organisations(id)
   );
   CREATE TABLE blobs (
     sha256 ${t} PRIMARY KEY,
     size bigint NOT NULL CHECK (size > 0),
     created_at ${t} NOT NULL
   );
   -- 'checking': an open upload's images are being checked, so expiry leaves it alone; cleared at start.
   CREATE TABLE uploads (
     id ${t} PRIMARY KEY,
     state ${t} NOT NULL CHECK (state IN ('open', 'sealed', 'refused')),
     project ${t},
     reason ${t},
     created_at ${t} NOT NULL,
     revision_id ${t},
     product_name ${t},
     revision_label ${t},
     checking boolean NOT NULL DEFAULT false,
     design_version ${t},
     organisation_id ${t}
   );
   CREATE INDEX uploads_by_state ON uploads(state, created_at);
   CREATE TABLE upload_files (
     upload_id ${t} NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
     path ${t} NOT NULL,
     size bigint NOT NULL,
     sha256 ${t} NOT NULL,
     PRIMARY KEY (upload_id, path)
   );
   CREATE INDEX upload_files_by_sha256 ON upload_files(sha256);
   CREATE TABLE revisions (
     id ${t} PRIMARY KEY,
     project_id ${t} NOT NULL REFERENCES projects(id),
     upload_id ${t} NOT NULL UNIQUE REFERENCES uploads(id),
     label ${t} NOT NULL,
     manifest_sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     summary ${t} NOT NULL,
     created_at ${t} NOT NULL,
     design_version ${t},
     cleared_at ${t}
   );
   ALTER TABLE uploads ADD CONSTRAINT uploads_revision_id_fkey FOREIGN KEY (revision_id) REFERENCES revisions(id);
   CREATE INDEX revisions_by_project ON revisions(project_id, created_at);
   CREATE INDEX revisions_by_manifest ON revisions(manifest_sha256);
   CREATE TABLE revision_files (
     revision_id ${t} NOT NULL REFERENCES revisions(id),
     path ${t} NOT NULL,
     sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     PRIMARY KEY (revision_id, path)
   );
   CREATE INDEX revision_files_by_sha256 ON revision_files(sha256);
   CREATE TABLE images (
     sha256 ${t} PRIMARY KEY REFERENCES blobs(sha256),
     width integer NOT NULL CHECK (width > 0),
     height integer NOT NULL CHECK (height > 0),
     thumbnail_sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     thumbnail_width integer NOT NULL CHECK (thumbnail_width > 0),
     thumbnail_height integer NOT NULL CHECK (thumbnail_height > 0),
     created_at ${t} NOT NULL
   );
   CREATE INDEX images_by_thumbnail ON images(thumbnail_sha256);
   -- Browser sessions and one-time pairing codes; only hashes are stored.
   CREATE TABLE sessions (
     id ${t} PRIMARY KEY,
     token_hash ${t} NOT NULL UNIQUE,
     created_at ${t} NOT NULL,
     expires_at ${t} NOT NULL,
     account ${t},
     browser ${t},
     address ${t}
   );
   CREATE INDEX sessions_by_expiry ON sessions(expires_at);
   CREATE INDEX sessions_by_account ON sessions(account, expires_at);
   CREATE TABLE pairing_codes (
     hash ${t} PRIMARY KEY,
     expires_at ${t} NOT NULL
   );
   -- One review per project (review.json), versioned for If-Match.
   CREATE TABLE reviews (
     project_id ${t} PRIMARY KEY REFERENCES projects(id),
     version integer NOT NULL CHECK (version > 0),
     body ${t} NOT NULL,
     updated_at ${t} NOT NULL
   );
   -- A design's versions, each the full list of path to blob; a named one has a name and a message.
   CREATE TABLE design_versions (
     id ${t} PRIMARY KEY,
     project_id ${t} NOT NULL REFERENCES projects(id),
     seq integer NOT NULL CHECK (seq > 0),
     name ${t},
     message ${t},
     created_at ${t} NOT NULL,
     created_by ${t} NOT NULL,
     UNIQUE (project_id, seq),
     UNIQUE (project_id, name)
   );
   CREATE TABLE design_version_files (
     version_id ${t} NOT NULL REFERENCES design_versions(id),
     path ${t} NOT NULL,
     sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     PRIMARY KEY (version_id, path)
   );
   CREATE INDEX design_version_files_by_sha256 ON design_version_files(sha256);
   -- Comments and decisions on designs, one row per item holding it as JSON; one decision per screen.
   CREATE TABLE design_comments (
     project_id ${t} NOT NULL REFERENCES projects(id),
     id ${t} NOT NULL,
     screen ${t} NOT NULL,
     created_at ${t} NOT NULL,
     body ${t} NOT NULL,
     direction ${t},
     PRIMARY KEY (project_id, id)
   );
   CREATE TABLE design_decisions (
     project_id ${t} NOT NULL REFERENCES projects(id),
     screen ${t} NOT NULL,
     body ${t} NOT NULL,
     PRIMARY KEY (project_id, screen)
   );
   -- The approvals of components and Stylesheet pages, beside those of states.
   CREATE TABLE design_part_approvals (
     project_id ${t} NOT NULL REFERENCES projects(id),
     part ${t} NOT NULL,
     body ${t} NOT NULL,
     PRIMARY KEY (project_id, part)
   );
   -- Content values that break a screen, sorted once into bug, expected or never.
   CREATE TABLE design_sorted (
     project_id ${t} NOT NULL REFERENCES projects(id),
     id ${t} NOT NULL,
     screen ${t} NOT NULL,
     field ${t} NOT NULL,
     problem ${t} NOT NULL,
     body ${t} NOT NULL,
     PRIMARY KEY (project_id, id),
     UNIQUE (project_id, screen, field, problem)
   );
   -- The results kept for a design (ports/result-store.ts).
   CREATE TABLE design_results (
     project_id ${t} NOT NULL REFERENCES projects(id),
     name ${t} NOT NULL,
     browser ${t} NOT NULL,
     body ${t} NOT NULL,
     bytes bigint NOT NULL,
     used_at ${t} NOT NULL,
     PRIMARY KEY (project_id, name)
   );
   CREATE INDEX design_results_by_use ON design_results(project_id, used_at);
   -- Directions: named alternatives to a design, as the files each checkpoint of one had changed since
   -- the design version it started from (a null hash: deleted).
   CREATE TABLE directions (
     project_id ${t} NOT NULL REFERENCES projects(id),
     id ${t} PRIMARY KEY,
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
     sentence ${t} NOT NULL CHECK (char_length(sentence) BETWEEN 1 AND 160),
     state ${t} NOT NULL CHECK (state IN ('open', 'used', 'closed')),
     base_version ${t} NOT NULL REFERENCES design_versions(id),
     used_version ${t} REFERENCES design_versions(id),
     created_at ${t} NOT NULL,
     created_by ${t} NOT NULL,
     closed_at ${t},
     closed_by ${t},
     closed_for ${t},
     differs ${t} NOT NULL
   );
   CREATE INDEX directions_by_project ON directions(project_id, state);
   CREATE TABLE direction_versions (
     id ${t} PRIMARY KEY,
     direction_id ${t} NOT NULL REFERENCES directions(id),
     seq bigint NOT NULL CHECK (seq > 0),
     message ${t},
     created_at ${t} NOT NULL,
     created_by ${t} NOT NULL,
     UNIQUE (direction_id, seq)
   );
   CREATE TABLE direction_files (
     version_id ${t} NOT NULL REFERENCES direction_versions(id),
     path ${t} NOT NULL,
     sha256 ${t} REFERENCES blobs(sha256),
     PRIMARY KEY (version_id, path)
   );
   CREATE INDEX direction_files_by_sha256 ON direction_files(sha256);
   -- People, their roles on organisations and projects, and the audit list.
   CREATE TABLE users (
     actor ${t} PRIMARY KEY,
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL,
     name ${t},
     email ${t},
     role ${t} CHECK (role IN ('owner', 'admin')),
     blocked integer NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
     created_at ${t} NOT NULL,
     signed_in_at ${t},
     verified integer NOT NULL DEFAULT 1 CHECK (verified IN (0, 1)),
     UNIQUE (issuer, subject)
   );
   CREATE UNIQUE INDEX users_one_owner ON users(role) WHERE role = 'owner';
   CREATE TABLE grants (
     holder ${t} NOT NULL,
     project ${t} NOT NULL,
     role ${t} NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer', 'none')),
     PRIMARY KEY (holder, project)
   );
   CREATE TABLE organisation_grants (
     holder ${t} NOT NULL,
     organisation ${t} NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
     role ${t} NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer')),
     PRIMARY KEY (holder, organisation)
   );
   CREATE TABLE audit_events (
     id ${t} PRIMARY KEY,
     at ${t} NOT NULL,
     kind ${t} NOT NULL,
     action ${t} NOT NULL,
     actor ${t},
     target ${t},
     project ${t},
     address ${t},
     outcome ${t} NOT NULL CHECK (outcome IN ('ok', 'refused')),
     detail ${t},
     repeat_key ${t},
     count integer NOT NULL CHECK (count > 0),
     owner ${t}
   );
   CREATE INDEX audit_events_by_time ON audit_events(at, id);
   CREATE INDEX audit_events_by_actor ON audit_events(actor, at);
   CREATE INDEX audit_events_by_kind ON audit_events(kind, at);
   CREATE INDEX audit_events_by_repeat ON audit_events(repeat_key, at);
   -- Personal access tokens. 'owner' is NULL for the Owner, who may not have signed in yet.
   CREATE TABLE tokens (
     id ${t} PRIMARY KEY,
     owner ${t},
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
     how ${t} NOT NULL CHECK (how IN ('created', 'mcp', 'migrated')),
     hash ${t} NOT NULL UNIQUE,
     hint ${t},
     permissions ${t} NOT NULL,
     created_at ${t} NOT NULL,
     expires_at ${t} NOT NULL,
     last_used_at ${t},
     revoked_at ${t},
     expiry_recorded integer NOT NULL DEFAULT 0 CHECK (expiry_recorded IN (0, 1))
   );
   CREATE INDEX tokens_by_owner ON tokens(owner, created_at);
   CREATE INDEX tokens_by_created ON tokens(created_at, id);
   -- Service accounts, and the verified but unregistered machines seen. A deleted account stays to
   -- name what it did; only a live one holds its issuer and subject.
   CREATE TABLE service_accounts (
     id ${t} PRIMARY KEY,
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 255),
     client_id ${t} CHECK (char_length(client_id) BETWEEN 1 AND 200),
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
     permissions ${t} NOT NULL,
     disabled integer NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
     created_at ${t} NOT NULL,
     last_used_at ${t},
     deleted_at ${t},
     organisations ${t}
   );
   CREATE UNIQUE INDEX service_accounts_live ON service_accounts(issuer, subject) WHERE deleted_at IS NULL;
   CREATE TABLE seen_machines (
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL,
     client_id ${t},
     refused integer NOT NULL CHECK (refused > 0),
     first_seen_at ${t} NOT NULL,
     last_seen_at ${t} NOT NULL,
     PRIMARY KEY (issuer, subject)
   );
   -- MCP sign-in: registered clients, and authorizations waiting for a person, holding a one-time
   -- code (its hash only) or naming the token the code made.
   CREATE TABLE oauth_clients (
     id ${t} PRIMARY KEY,
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
     redirect_uris ${t} NOT NULL,
     address ${t} NOT NULL,
     created_at ${t} NOT NULL,
     used_until ${t}
   );
   CREATE TABLE oauth_authorizations (
     id ${t} PRIMARY KEY,
     client_id ${t} NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
     redirect_uri ${t} NOT NULL,
     state ${t},
     code_challenge ${t} NOT NULL,
     resource ${t} NOT NULL,
     address ${t} NOT NULL,
     created_at ${t} NOT NULL,
     expires_at ${t} NOT NULL,
     code_hash ${t} UNIQUE,
     actor ${t},
     owner ${t},
     permissions ${t},
     token_id ${t}
   );
   CREATE INDEX oauth_authorizations_by_client ON oauth_authorizations(client_id);
   CREATE INDEX oauth_authorizations_by_expiry ON oauth_authorizations(expires_at);
   -- Which screenshots are kept; a new installation clears old ones.
   CREATE TABLE installation_settings (
     id bigint PRIMARY KEY CHECK (id = 1),
     screenshots ${t} NOT NULL CHECK (screenshots IN ('newest', 'all'))
   );
   -- What comparing an approved screenshot with a newer one found, by the two files' hashes.
   CREATE TABLE shot_verdicts (
     before_sha256 ${t} NOT NULL,
     after_sha256 ${t} NOT NULL,
     verdict ${t} NOT NULL CHECK (verdict IN ('same', 'differs', 'unreadable')),
     compared_at ${t} NOT NULL,
     PRIMARY KEY (before_sha256, after_sha256)
   );
   INSERT INTO organisations (id, name, created_at)
     VALUES (md5(random()::text || clock_timestamp()::text), 'My organisation',
       to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
   INSERT INTO installation_settings (id, screenshots) VALUES (1, 'newest');`;

/** The steps after `baseVersion`, one per version, run on old and new databases alike. */
export const laterSteps: readonly string[] = [
  // 17 (SQLite 26): a project's settings; a removed person.
  `ALTER TABLE projects ADD COLUMN largest_text integer NOT NULL DEFAULT 200 CHECK (largest_text IN (100, 130, 150, 200));
   ALTER TABLE users ADD COLUMN removed integer NOT NULL DEFAULT 0 CHECK (removed IN (0, 1));`,
];

export const schemaVersion = baseVersion + laterSteps.length;
