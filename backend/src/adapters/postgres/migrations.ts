/* PostgreSQL's numbered forward migrations. A released step is never edited; a new step is appended, and recorded in
   `beetle_design_migrations`. Step 1 is SQLite's schema 10 in one step; each later step mirrors one of SQLite's, so the
   import (`import-sqlite.ts`) copies table for table. Text columns use the "C" collation, ordering bytes as SQLite
   does, whatever the database's locale; times stay ISO 8601 text, as in SQLite. */
import { organisationsStep, type Step } from './organisations-step.js';
import { resultsStep } from './results-step.js';

const t = 'text COLLATE "C"';

export const migrations: readonly Step[] = [
  `CREATE TABLE projects (
     id ${t} PRIMARY KEY,
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
     created_at ${t} NOT NULL
   );
   CREATE TABLE push_tokens (
     id ${t} PRIMARY KEY,
     hash ${t} NOT NULL UNIQUE,
     created_at ${t} NOT NULL
   );
   CREATE TABLE blobs (
     sha256 ${t} PRIMARY KEY,
     size bigint NOT NULL CHECK (size > 0),
     created_at ${t} NOT NULL
   );
   CREATE TABLE uploads (
     id ${t} PRIMARY KEY,
     state ${t} NOT NULL CHECK (state IN ('open', 'sealed', 'refused')),
     project ${t},
     reason ${t},
     created_at ${t} NOT NULL,
     revision_id ${t},
     product_name ${t},
     revision_label ${t},
     checking boolean NOT NULL DEFAULT false
   );
   CREATE TABLE upload_files (
     upload_id ${t} NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
     path ${t} NOT NULL,
     size bigint NOT NULL,
     sha256 ${t} NOT NULL,
     PRIMARY KEY (upload_id, path)
   );
   CREATE TABLE revisions (
     id ${t} PRIMARY KEY,
     project_id ${t} NOT NULL REFERENCES projects(id),
     upload_id ${t} NOT NULL UNIQUE REFERENCES uploads(id),
     label ${t} NOT NULL,
     manifest_sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     summary ${t} NOT NULL,
     created_at ${t} NOT NULL
   );
   ALTER TABLE uploads ADD CONSTRAINT uploads_revision_id_fkey FOREIGN KEY (revision_id) REFERENCES revisions(id);
   CREATE INDEX revisions_by_project ON revisions(project_id, created_at);
   CREATE TABLE revision_files (
     revision_id ${t} NOT NULL REFERENCES revisions(id),
     path ${t} NOT NULL,
     sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     PRIMARY KEY (revision_id, path)
   );
   CREATE TABLE images (
     sha256 ${t} PRIMARY KEY REFERENCES blobs(sha256),
     width integer NOT NULL CHECK (width > 0),
     height integer NOT NULL CHECK (height > 0),
     thumbnail_sha256 ${t} NOT NULL REFERENCES blobs(sha256),
     thumbnail_width integer NOT NULL CHECK (thumbnail_width > 0),
     thumbnail_height integer NOT NULL CHECK (thumbnail_height > 0),
     created_at ${t} NOT NULL
   );
   CREATE TABLE sessions (
     id ${t} PRIMARY KEY,
     token_hash ${t} NOT NULL UNIQUE,
     created_at ${t} NOT NULL,
     expires_at ${t} NOT NULL,
     account ${t},
     browser ${t},
     address ${t},
     role ${t} NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'viewer'))
   );
   CREATE INDEX sessions_by_expiry ON sessions(expires_at);
   CREATE INDEX sessions_by_account ON sessions(account, expires_at);
   CREATE INDEX sessions_by_role ON sessions(role, expires_at);
   CREATE TABLE pairing_codes (
     hash ${t} PRIMARY KEY,
     expires_at ${t} NOT NULL
   );
   CREATE INDEX uploads_by_state ON uploads(state, created_at);
   CREATE INDEX upload_files_by_sha256 ON upload_files(sha256);
   CREATE INDEX revision_files_by_sha256 ON revision_files(sha256);
   CREATE INDEX revisions_by_manifest ON revisions(manifest_sha256);
   CREATE INDEX images_by_thumbnail ON images(thumbnail_sha256);
   CREATE TABLE reviews (
     project_id ${t} PRIMARY KEY REFERENCES projects(id),
     version integer NOT NULL CHECK (version > 0),
     body ${t} NOT NULL,
     updated_at ${t} NOT NULL
   );
   CREATE TABLE oidc_owner (
     singleton integer PRIMARY KEY CHECK (singleton = 1),
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL,
     name ${t},
     email ${t}
   );
   CREATE TABLE viewer_entries (
     id ${t} PRIMARY KEY,
     kind ${t} NOT NULL CHECK (kind IN ('email', 'domain')),
     value ${t} NOT NULL CHECK (char_length(value) BETWEEN 1 AND 254),
     created_at ${t} NOT NULL,
     created_by ${t} NOT NULL,
     UNIQUE (kind, value)
   );
   CREATE TABLE identities (
     actor ${t} PRIMARY KEY,
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL,
     name ${t},
     email ${t},
     signed_in_at ${t} NOT NULL,
     UNIQUE (issuer, subject)
   );`,
  // 2: designs (D2), as SQLite's step 11.
  `ALTER TABLE projects ADD COLUMN kind ${t} NOT NULL DEFAULT 'screenshots' CHECK (kind IN ('screenshots', 'design'));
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
   CREATE INDEX design_version_files_by_sha256 ON design_version_files(sha256);`,
  // 3: comments and decisions on designs, as SQLite's step 12.
  `CREATE TABLE design_comments (
     project_id ${t} NOT NULL REFERENCES projects(id),
     id ${t} NOT NULL,
     screen ${t} NOT NULL,
     created_at ${t} NOT NULL,
     body ${t} NOT NULL,
     PRIMARY KEY (project_id, id)
   );
   CREATE TABLE design_decisions (
     project_id ${t} NOT NULL REFERENCES projects(id),
     screen ${t} NOT NULL,
     body ${t} NOT NULL,
     PRIMARY KEY (project_id, screen)
   );`,
  // 4: members and roles, as SQLite's step 13.
  `CREATE TABLE users (
     actor ${t} PRIMARY KEY,
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL,
     name ${t},
     email ${t},
     role ${t} CHECK (role IN ('owner', 'admin')),
     own integer NOT NULL DEFAULT 0 CHECK (own IN (0, 1)),
     blocked integer NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
     created_at ${t} NOT NULL,
     signed_in_at ${t},
     UNIQUE (issuer, subject)
   );
   CREATE UNIQUE INDEX users_one_owner ON users(role) WHERE role = 'owner';
   INSERT INTO users (actor, issuer, subject, name, email, role, created_at)
     SELECT 'user:' || left(encode(sha256(convert_to(issuer || chr(10) || subject, 'UTF8')), 'hex'), 16),
       issuer, subject, name, email, 'owner', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     FROM oidc_owner;
   INSERT INTO users (actor, issuer, subject, name, email, created_at, signed_in_at)
     SELECT actor, issuer, subject, name, email, signed_in_at, signed_in_at FROM identities
     ON CONFLICT DO NOTHING;
   UPDATE users SET signed_in_at = (SELECT signed_in_at FROM identities WHERE identities.actor = users.actor)
     WHERE role = 'owner';
   CREATE TABLE access_rules (
     id ${t} PRIMARY KEY,
     kind ${t} NOT NULL CHECK (kind IN ('email', 'domain')),
     value ${t} NOT NULL CHECK (char_length(value) BETWEEN 1 AND 254),
     role ${t} NOT NULL CHECK (role IN ('reviewer', 'viewer')),
     created_at ${t} NOT NULL,
     created_by ${t} NOT NULL,
     UNIQUE (kind, value)
   );
   INSERT INTO access_rules (id, kind, value, role, created_at, created_by)
     SELECT id, kind, value, 'viewer', created_at, created_by FROM viewer_entries;
   CREATE TABLE grants (
     holder ${t} NOT NULL,
     project ${t} NOT NULL,
     role ${t} NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer', 'none')),
     PRIMARY KEY (holder, project)
   );
   INSERT INTO grants (holder, project, role) SELECT id, '', 'viewer' FROM viewer_entries;
   DROP TABLE viewer_entries;
   DROP TABLE identities;
   DROP TABLE oidc_owner;
   DROP INDEX sessions_by_role;
   ALTER TABLE sessions DROP COLUMN role;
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
     count integer NOT NULL CHECK (count > 0)
   );
   CREATE INDEX audit_events_by_time ON audit_events(at, id);
   CREATE INDEX audit_events_by_actor ON audit_events(actor, at);
   CREATE INDEX audit_events_by_kind ON audit_events(kind, at);
   CREATE INDEX audit_events_by_repeat ON audit_events(repeat_key, at);`,
  // 5: personal access tokens, as SQLite's step 14.
  `CREATE TABLE tokens (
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
   INSERT INTO tokens (id, name, how, hash, permissions, created_at, expires_at)
     SELECT id, 'Push token', 'migrated', hash, 'read,comment,upload,edit_designs', created_at,
       to_char((now() + interval '365 days') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     FROM push_tokens;
   DROP TABLE push_tokens;
   CREATE INDEX tokens_by_owner ON tokens(owner, created_at);
   CREATE INDEX tokens_by_created ON tokens(created_at, id);
   ALTER TABLE audit_events ADD COLUMN owner ${t};`,
  // 6: service accounts and seen machines, as SQLite's step 15.
  `CREATE TABLE service_accounts (
     id ${t} PRIMARY KEY,
     issuer ${t} NOT NULL,
     subject ${t} NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 255),
     client_id ${t} CHECK (char_length(client_id) BETWEEN 1 AND 200),
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
     permissions ${t} NOT NULL,
     disabled integer NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
     created_at ${t} NOT NULL,
     last_used_at ${t},
     deleted_at ${t}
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
   );`,
  // 7: MCP sign-in, as SQLite's step 16.
  `CREATE TABLE oauth_clients (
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
   CREATE INDEX oauth_authorizations_by_expiry ON oauth_authorizations(expires_at);`,
  // 8: the pairs an Admin corrected between a design and its implementation (SQLite 17).
  `CREATE TABLE pairs (
     project_id ${t} NOT NULL REFERENCES projects(id),
     kind ${t} NOT NULL CHECK (kind IN ('case', 'skin', 'viewport')),
     implementation ${t} NOT NULL,
     design ${t},
     paired_by ${t} NOT NULL,
     paired_at ${t} NOT NULL,
     PRIMARY KEY (project_id, kind, implementation)
   );`,
  // 9: sorted content breaks (SQLite's 18).
  `CREATE TABLE design_sorted (
     project_id ${t} NOT NULL REFERENCES projects(id),
     id ${t} NOT NULL,
     screen ${t} NOT NULL,
     field ${t} NOT NULL,
     problem ${t} NOT NULL,
     body ${t} NOT NULL,
     PRIMARY KEY (project_id, id),
     UNIQUE (project_id, screen, field, problem)
   );`,
  // 10: the design's named version that screenshots were built from, as their upload says.
  `ALTER TABLE uploads ADD COLUMN design_version ${t};
   ALTER TABLE revisions ADD COLUMN design_version ${t};`,
  // 11: directions, their comments, and the unused pairs table dropped (SQLite's 20).
  `CREATE TABLE directions (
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
   ALTER TABLE design_comments ADD COLUMN direction ${t};
   DROP TABLE pairs;`,
  // 12: organisations, and joining without invites.
  organisationsStep,
  // 13: clearing old screenshots (SQLite's 22).
  `ALTER TABLE revisions ADD COLUMN cleared_at ${t};
   CREATE TABLE installation_settings (
     id bigint PRIMARY KEY CHECK (id = 1),
     screenshots ${t} NOT NULL CHECK (screenshots IN ('newest', 'all'))
   );
   INSERT INTO installation_settings (id, screenshots) VALUES (1, 'all');`,
  resultsStep, // 14: what browsers found on a design.
];

export const schemaVersion = migrations.length;

/** Every table still used, parents before children: the import's copy order. */
export const tables = [
  'organisations',
  'projects',
  'tokens',
  'blobs',
  'uploads',
  'upload_files',
  'revisions',
  'revision_files',
  'images',
  'sessions',
  'pairing_codes',
  'reviews',
  'users',
  'organisation_grants',
  'grants',
  'audit_events',
  'design_versions',
  'design_version_files',
  'directions',
  'direction_versions',
  'direction_files',
  'design_comments',
  'design_decisions',
  'service_accounts',
  'seen_machines',
  'oauth_clients',
  'oauth_authorizations',
  'design_sorted',
  'installation_settings',
  'design_results',
] as const;
