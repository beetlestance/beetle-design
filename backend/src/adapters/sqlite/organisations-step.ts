/* Schema 21: organisations. Every project moves into one first organisation and each person's
   access is rewritten by domain/access-upgrade.ts, so nobody gains anything; access rules go.
   `verified` is 1 for everyone already here: only a verified email could claim or be admitted. */
import type { DatabaseSync } from 'node:sqlite';
import { upgradeAccess, type FormerGrant, type FormerRule, type FormerUser } from '../../domain/access-upgrade.js';

export type Step = string | { before: string; convert(db: DatabaseSync): void; after: string };

/** The first organisation's name; the installation renames it. */
export const firstOrganisationName = 'My organisation';

const before = `CREATE TABLE organisations (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
     created_at TEXT NOT NULL
   ) STRICT;
   INSERT INTO organisations (id, name, created_at)
     VALUES (lower(hex(randomblob(16))), '${firstOrganisationName}', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
   ALTER TABLE projects ADD COLUMN organisation_id TEXT REFERENCES organisations(id);
   UPDATE projects SET organisation_id = (SELECT id FROM organisations);
   CREATE TABLE organisation_grants (
     holder TEXT NOT NULL,
     organisation TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
     role TEXT NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer')),
     PRIMARY KEY (holder, organisation)
   ) STRICT, WITHOUT ROWID;
   ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 1 CHECK (verified IN (0, 1));
   ALTER TABLE uploads ADD COLUMN organisation_id TEXT;
   ALTER TABLE service_accounts ADD COLUMN organisations TEXT;
   UPDATE service_accounts SET organisations = (SELECT id FROM organisations);`;

type UserRow = Omit<FormerUser, 'own' | 'blocked'> & { own: number; blocked: number };

function convert(db: DatabaseSync): void {
  const all = <T>(sql: string) => db.prepare(sql).all() as unknown as T[];
  const [organisation] = all<{ id: string }>('SELECT id FROM organisations');
  const { grants, organisationGrants } = upgradeAccess(
    {
      users: all<UserRow>('SELECT actor, email, role, own, blocked FROM users').map((user) => ({
        ...user,
        own: user.own === 1,
        blocked: user.blocked === 1,
      })),
      rules: all<FormerRule>('SELECT id, kind, value FROM access_rules'),
      grants: all<FormerGrant>('SELECT holder, project, role FROM grants'),
      projects: all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((project) => project.id),
    },
    organisation?.id ?? '',
  );
  db.exec('DELETE FROM grants');
  const single = db.prepare('INSERT INTO grants (holder, project, role) VALUES (?, ?, ?)');
  for (const grant of grants) single.run(grant.holder, grant.project, grant.role);
  const whole = db.prepare('INSERT INTO organisation_grants (holder, organisation, role) VALUES (?, ?, ?)');
  for (const grant of organisationGrants) whole.run(grant.holder, grant.organisation, grant.role);
}

/** Revokes the tokens of people the upgrade leaves with no role, with one audit row each, as any
    change that does so. `now` and `newId` are the database's own expressions. */
export const revokeAtUpgrade = (now: string, newId: string) => `
   CREATE TEMPORARY TABLE upgrade_lost AS
     SELECT u.actor, COALESCE(u.name, u.email, 'Member') AS label, count(*) AS n
     FROM users u JOIN tokens t ON t.owner = u.actor AND t.revoked_at IS NULL
     WHERE u.role IS NULL
       AND u.actor NOT IN (SELECT holder FROM grants)
       AND u.actor NOT IN (SELECT holder FROM organisation_grants)
     GROUP BY u.actor, u.name, u.email;
   INSERT INTO audit_events
     (id, at, kind, action, actor, target, project, address, outcome, detail, repeat_key, count, owner)
     SELECT ${newId}, ${now}, 'token', 'token_revoked',
       (SELECT actor FROM users WHERE role = 'owner'), label, NULL, NULL, 'ok',
       label || ': ' || n || CASE WHEN n = 1 THEN ' token' ELSE ' tokens' END
         || ' revoked at the upgrade, which left no access', NULL, 1, actor
     FROM upgrade_lost;
   UPDATE tokens SET revoked_at = ${now}
     WHERE revoked_at IS NULL AND owner IN (SELECT actor FROM upgrade_lost);
   DROP TABLE upgrade_lost;`;

export const organisationsStep: Step = {
  before,
  convert,
  after: `${revokeAtUpgrade("strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", 'lower(hex(randomblob(16)))')}
   DROP TABLE access_rules; ALTER TABLE users DROP COLUMN own;`,
};
