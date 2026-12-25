/* Step 12: organisations, as SQLite's step 21 (adapters/sqlite/organisations-step.ts). */
import { upgradeAccess, type FormerGrant, type FormerRule, type FormerUser } from '../../domain/access-upgrade.js';
import { firstOrganisationName, revokeAtUpgrade } from '../sqlite/organisations-step.js';
import { rows, type Sql } from './sql.js';

export type Step = string | { before: string; convert(sql: Sql): Promise<void>; after: string };

const t = 'text COLLATE "C"';

const before = `CREATE TABLE organisations (
     id ${t} PRIMARY KEY,
     name ${t} NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
     created_at ${t} NOT NULL
   );
   INSERT INTO organisations (id, name, created_at)
     VALUES (md5(random()::text || clock_timestamp()::text), '${firstOrganisationName}',
       to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
   ALTER TABLE projects ADD COLUMN organisation_id ${t} REFERENCES organisations(id);
   UPDATE projects SET organisation_id = (SELECT id FROM organisations);
   CREATE TABLE organisation_grants (
     holder ${t} NOT NULL,
     organisation ${t} NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
     role ${t} NOT NULL CHECK (role IN ('admin', 'reviewer', 'viewer')),
     PRIMARY KEY (holder, organisation)
   );
   ALTER TABLE users ADD COLUMN verified integer NOT NULL DEFAULT 1 CHECK (verified IN (0, 1));
   ALTER TABLE uploads ADD COLUMN organisation_id ${t};
   ALTER TABLE service_accounts ADD COLUMN organisations ${t};
   UPDATE service_accounts SET organisations = (SELECT id FROM organisations);`;

type UserRow = Omit<FormerUser, 'own' | 'blocked'> & { own: number; blocked: number };

async function former(sql: Sql) {
  const users = await rows<UserRow>(sql, 'SELECT actor, email, role, own, blocked FROM users');
  return {
    users: users.map((user) => ({ ...user, own: user.own === 1, blocked: user.blocked === 1 })),
    rules: await rows<FormerRule>(sql, 'SELECT id, kind, value FROM access_rules'),
    grants: await rows<FormerGrant>(sql, 'SELECT holder, project, role FROM grants'),
    projects: (await rows<{ id: string }>(sql, 'SELECT id FROM projects ORDER BY id')).map((project) => project.id),
  };
}

async function convert(sql: Sql): Promise<void> {
  const [organisation] = await rows<{ id: string }>(sql, 'SELECT id FROM organisations');
  const { grants, organisationGrants } = upgradeAccess(await former(sql), organisation?.id ?? '');
  await sql.query('DELETE FROM grants');
  for (const grant of grants)
    await sql.query('INSERT INTO grants (holder, project, role) VALUES ($1, $2, $3)', [
      grant.holder,
      grant.project,
      grant.role,
    ]);
  for (const grant of organisationGrants)
    await sql.query('INSERT INTO organisation_grants (holder, organisation, role) VALUES ($1, $2, $3)', [
      grant.holder,
      grant.organisation,
      grant.role,
    ]);
}

export const organisationsStep: Step = {
  before,
  convert,
  after: `${revokeAtUpgrade(
    `to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
    'md5(random()::text || actor)',
  )}
   DROP TABLE access_rules; ALTER TABLE users DROP COLUMN own;`,
};
