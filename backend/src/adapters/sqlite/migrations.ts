/* Numbered forward migrations. A released step is never edited; a new step is appended.
   `PRAGMA user_version` records the last step applied. */
import { verdictsStep } from './verdicts-step.js';
import { resultsStep } from './results-step.js';
import { organisationsStep, type Step } from './organisations-step.js';

export const migrations: readonly Step[] = [
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
     created_at TEXT NOT NULL
   ) STRICT;`,
  `CREATE TABLE push_tokens (
     id TEXT PRIMARY KEY,
     hash TEXT NOT NULL UNIQUE,
     created_at TEXT NOT NULL
   ) STRICT;
   CREATE TABLE blobs (
     sha256 TEXT PRIMARY KEY,
     size INTEGER NOT NULL CHECK (size > 0),
     created_at TEXT NOT NULL
   ) STRICT;
   CREATE TABLE uploads (
     id TEXT PRIMARY KEY,
     state TEXT NOT NULL CHECK (state IN ('open', 'sealed', 'refused')),
     project TEXT,
     reason TEXT,
     created_at TEXT NOT NULL
   ) STRICT;
   CREATE TABLE upload_files (
     upload_id TEXT NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
     path TEXT NOT NULL,
     size INTEGER NOT NULL,
     sha256 TEXT NOT NULL,
     PRIMARY KEY (upload_id, path)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE revisions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES projects(id),
     upload_id TEXT NOT NULL UNIQUE REFERENCES uploads(id),
     label TEXT NOT NULL,
     manifest_sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     summary TEXT NOT NULL,
     created_at TEXT NOT NULL
   ) STRICT;
   CREATE INDEX revisions_by_project ON revisions(project_id, created_at);
   CREATE TABLE revision_files (
     revision_id TEXT NOT NULL REFERENCES revisions(id),
     path TEXT NOT NULL,
     sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     PRIMARY KEY (revision_id, path)
   ) STRICT, WITHOUT ROWID;`,
  // 3: images decoded once with their thumbnails; the revision a sealed upload published.
  `CREATE TABLE images (
     sha256 TEXT PRIMARY KEY REFERENCES blobs(sha256),
     width INTEGER NOT NULL CHECK (width > 0),
     height INTEGER NOT NULL CHECK (height > 0),
     thumbnail_sha256 TEXT NOT NULL REFERENCES blobs(sha256),
     thumbnail_width INTEGER NOT NULL CHECK (thumbnail_width > 0),
     thumbnail_height INTEGER NOT NULL CHECK (thumbnail_height > 0),
     created_at TEXT NOT NULL
   ) STRICT, WITHOUT ROWID;
   ALTER TABLE uploads ADD COLUMN revision_id TEXT REFERENCES revisions(id);`,
  // 4: browser sessions, one per client, and one-time pairing codes; only hashes are stored.
  `CREATE TABLE sessions (
     id TEXT PRIMARY KEY,
     token_hash TEXT NOT NULL UNIQUE,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL
   ) STRICT;
   CREATE INDEX sessions_by_expiry ON sessions(expires_at);
   CREATE TABLE pairing_codes (
     hash TEXT PRIMARY KEY,
     expires_at TEXT NOT NULL
   ) STRICT, WITHOUT ROWID;`,
  // 5: what an upload says it is, once its manifest was read, for Home's activity list; and
  // lookups by hash, so removing an upload can tell which blobs nothing else uses.
  `ALTER TABLE uploads ADD COLUMN product_name TEXT;
   ALTER TABLE uploads ADD COLUMN revision_label TEXT;
   CREATE INDEX uploads_by_state ON uploads(state, created_at);
   CREATE INDEX upload_files_by_sha256 ON upload_files(sha256);
   CREATE INDEX revision_files_by_sha256 ON revision_files(sha256);
   CREATE INDEX revisions_by_manifest ON revisions(manifest_sha256);
   CREATE INDEX images_by_thumbnail ON images(thumbnail_sha256);`,
  // 6: one review per project (review.json), versioned for If-Match.
  `CREATE TABLE reviews (
     project_id TEXT PRIMARY KEY REFERENCES projects(id),
     version INTEGER NOT NULL CHECK (version > 0),
     body TEXT NOT NULL,
     updated_at TEXT NOT NULL
   ) STRICT, WITHOUT ROWID;`,
  // 7: the first verified OIDC owner permanently binds the installation to a subject.
  `CREATE TABLE oidc_owner (
     singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL
   ) STRICT;`,
  // 8: identities (decision 022). The owner's display name and email from the provider, kept up
  // to date at each sign-in; each session's account (`local` or `user:<id>`; NULL before this
  // step, read as the installation's owner), a short summary of its browser and its address.
  `ALTER TABLE oidc_owner ADD COLUMN name TEXT;
   ALTER TABLE oidc_owner ADD COLUMN email TEXT;
   ALTER TABLE sessions ADD COLUMN account TEXT;
   ALTER TABLE sessions ADD COLUMN browser TEXT;
   ALTER TABLE sessions ADD COLUMN address TEXT;
   CREATE INDEX sessions_by_account ON sessions(account, expires_at);`,
  // 9: Viewers (decision 022, stage 2). The owner's allow-list of exact emails and domains; each
  // Viewer's identity by issuer and subject with the name and email of their latest sign-in; and
  // each session's role, set at sign-in and never changed. Every session before this step was
  // the owner's: only the owner could sign in.
  `CREATE TABLE viewer_entries (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL CHECK (kind IN ('email', 'domain')),
     value TEXT NOT NULL CHECK (length(value) BETWEEN 1 AND 254),
     created_at TEXT NOT NULL,
     created_by TEXT NOT NULL,
     UNIQUE (kind, value)
   ) STRICT;
   CREATE TABLE identities (
     actor TEXT PRIMARY KEY,
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL,
     name TEXT,
     email TEXT,
     signed_in_at TEXT NOT NULL,
     UNIQUE (issuer, subject)
   ) STRICT;
   ALTER TABLE sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'viewer'));
   CREATE INDEX sessions_by_role ON sessions(role, expires_at);`,
  // 10: whether an open upload's images are being checked. Expiry reads it in the statement that
  // refuses, so a check that started just before can never be expired under it. Cleared at start.
  `ALTER TABLE uploads ADD COLUMN checking INTEGER NOT NULL DEFAULT 0 CHECK (checking IN (0, 1));`,
  // 11: designs (D2). A project is screenshots (pushed revisions) or a design (HTML and CSS files).
  // A design's versions are internal: each is the full list of path -> blob, the first `seq` 1;
  // a named version (v1, v2, ...) has a name and its intent as the message.
  `ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'screenshots' CHECK (kind IN ('screenshots', 'design'));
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
   CREATE INDEX design_version_files_by_sha256 ON design_version_files(sha256);`,
  // 12: comments and decisions on designs (D2 step 4), one row per item holding it as JSON
  // (`design-comment`, `design-decision`); one decision per screen.
  `CREATE TABLE design_comments (
     project_id TEXT NOT NULL REFERENCES projects(id),
     id TEXT NOT NULL,
     screen TEXT NOT NULL,
     created_at TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, id)
   ) STRICT;
   CREATE TABLE design_decisions (
     project_id TEXT NOT NULL REFERENCES projects(id),
     screen TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, screen)
   ) STRICT;`,
  // 13: members and roles (decision 022, stage 3). `users` takes over the owner and the Viewers'
  // identities, with the installation role; the allow-list becomes access rules, each entry a
  // Viewer on every project as before; `grants` holds the roles of people and rules; sessions no
  // longer store a role (it is read on every request); the audit list. `beetle_actor` is the
  // actor id of a provider account, registered by `migrate` (database.ts).
  `CREATE TABLE users (
     actor TEXT PRIMARY KEY,
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL,
     name TEXT,
     email TEXT,
     role TEXT CHECK (role IN ('owner', 'admin')),
     own INTEGER NOT NULL DEFAULT 0 CHECK (own IN (0, 1)),
     blocked INTEGER NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
     created_at TEXT NOT NULL,
     signed_in_at TEXT,
     UNIQUE (issuer, subject)
   ) STRICT;
   CREATE UNIQUE INDEX users_one_owner ON users(role) WHERE role = 'owner';
   INSERT INTO users (actor, issuer, subject, name, email, role, created_at)
     SELECT beetle_actor(issuer, subject), issuer, subject, name, email, 'owner', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     FROM oidc_owner;
   INSERT INTO users (actor, issuer, subject, name, email, created_at, signed_in_at)
     SELECT actor, issuer, subject, name, email, signed_in_at, signed_in_at FROM identities WHERE true
     ON CONFLICT DO NOTHING;
   UPDATE users SET signed_in_at = (SELECT signed_in_at FROM identities WHERE identities.actor = users.actor)
     WHERE role = 'owner';
   CREATE TABLE access_rules (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL CHECK (kind IN ('email', 'domain')),
     value TEXT NOT NULL CHECK (length(value) BETWEEN 1 AND 254),
     role TEXT NOT NULL CHECK (role IN ('reviewer', 'viewer')),
     created_at TEXT NOT NULL,
     created_by TEXT NOT NULL,
     UNIQUE (kind, value)
   ) STRICT;
   INSERT INTO access_rules (id, kind, value, role, created_at, created_by)
     SELECT id, kind, value, 'viewer', created_at, created_by FROM viewer_entries;
   CREATE TABLE grants (
     holder TEXT NOT NULL,
     project TEXT NOT NULL,
     role TEXT NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer', 'none')),
     PRIMARY KEY (holder, project)
   ) STRICT, WITHOUT ROWID;
   INSERT INTO grants (holder, project, role) SELECT id, '', 'viewer' FROM viewer_entries;
   DROP TABLE viewer_entries;
   DROP TABLE identities;
   DROP TABLE oidc_owner;
   DROP INDEX sessions_by_role;
   ALTER TABLE sessions DROP COLUMN role;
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
     count INTEGER NOT NULL CHECK (count > 0)
   ) STRICT;
   CREATE INDEX audit_events_by_time ON audit_events(at, id);
   CREATE INDEX audit_events_by_actor ON audit_events(actor, at);
   CREATE INDEX audit_events_by_kind ON audit_events(kind, at);
   CREATE INDEX audit_events_by_repeat ON audit_events(repeat_key, at);`,
  // 14: personal access tokens. The push token becomes one of the Owner's, named "Push token",
  // with the same hash and every permission it had, expiring a year from now. `owner` is NULL for
  // the Owner, who may not have signed in yet.
  `CREATE TABLE tokens (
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
   INSERT INTO tokens (id, name, how, hash, permissions, created_at, expires_at)
     SELECT id, 'Push token', 'migrated', hash, 'read,comment,upload,edit_designs', created_at,
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+365 days')
     FROM push_tokens;
   DROP TABLE push_tokens;
   CREATE INDEX tokens_by_owner ON tokens(owner, created_at);
   CREATE INDEX tokens_by_created ON tokens(created_at, id);
   ALTER TABLE audit_events ADD COLUMN owner TEXT;`,
  // 15: service accounts, and the verified but unregistered machines seen. A deleted account
  // stays to name what it did; only a live one holds its issuer and subject.
  `CREATE TABLE service_accounts (
     id TEXT PRIMARY KEY,
     issuer TEXT NOT NULL,
     subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
     client_id TEXT CHECK (length(client_id) BETWEEN 1 AND 200),
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
     permissions TEXT NOT NULL,
     disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
     created_at TEXT NOT NULL,
     last_used_at TEXT,
     deleted_at TEXT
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
   ) STRICT;`,
  // 16: MCP sign-in. Registered clients, and authorizations waiting for a person, holding a
  // one-time code (its hash only) or naming the token the code made.
  `CREATE TABLE oauth_clients (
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
   CREATE INDEX oauth_authorizations_by_expiry ON oauth_authorizations(expires_at);`,
  // 17: the pairs an Admin corrected between a design and its implementation (null: not in the design).
  `CREATE TABLE pairs (
     project_id TEXT NOT NULL REFERENCES projects(id),
     kind TEXT NOT NULL CHECK (kind IN ('case', 'skin', 'viewport')),
     implementation TEXT NOT NULL,
     design TEXT,
     paired_by TEXT NOT NULL,
     paired_at TEXT NOT NULL,
     PRIMARY KEY (project_id, kind, implementation)
   ) STRICT;`,
  // 18: content values that break a screen, sorted once into bug, expected or never.
  `CREATE TABLE design_sorted (
     project_id TEXT NOT NULL REFERENCES projects(id),
     id TEXT NOT NULL,
     screen TEXT NOT NULL,
     field TEXT NOT NULL,
     problem TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, id),
     UNIQUE (project_id, screen, field, problem)
   ) STRICT;`,
  // 19: the design's named version that screenshots were built from, as their upload says.
  `ALTER TABLE uploads ADD COLUMN design_version TEXT;
   ALTER TABLE revisions ADD COLUMN design_version TEXT;`,
  // 20: directions (D5): a named alternative to a design, as the files each checkpoint of it had
  // changed since the design version it started from (a null hash: deleted), and its own comments.
  // The unused pairs table goes.
  `CREATE TABLE directions (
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
   ALTER TABLE design_comments ADD COLUMN direction TEXT;
   DROP TABLE pairs;`,
  // 21: organisations, and joining without invites.
  organisationsStep,
  // 22: clearing old screenshots. A database that was here before keeps every picture;
  // `newInstallation` turns clearing on for one made by this run.
  `ALTER TABLE revisions ADD COLUMN cleared_at TEXT;
   CREATE TABLE installation_settings (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     screenshots TEXT NOT NULL CHECK (screenshots IN ('newest', 'all'))
   ) STRICT;
   INSERT INTO installation_settings (id, screenshots) VALUES (1, 'all');`,
  resultsStep, // 23: what browsers found on a design.
  // 24: the approvals of components and Stylesheet pages, beside those of states.
  `CREATE TABLE design_part_approvals (
     project_id TEXT NOT NULL REFERENCES projects(id),
     part TEXT NOT NULL,
     body TEXT NOT NULL,
     PRIMARY KEY (project_id, part)
   ) STRICT;`,
  verdictsStep, // 25: what comparing approved screenshots with newer ones found.
];
export const schemaVersion = migrations.length;

/** Run in the migration's transaction when the database had no schema before it. */
export const newInstallation = "UPDATE installation_settings SET screenshots = 'newest'";
