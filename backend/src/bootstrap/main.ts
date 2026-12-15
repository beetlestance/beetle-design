/* Backend entry: refuses to start unless setup has migrated the database to this release. */
import { loadConfig } from './config.js';
import { openDatabase, schemaState } from '../adapters/sqlite/database.js';
import { schemaVersion } from '../adapters/sqlite/migrations.js';
import { wire } from './wiring.js';
import pkg from '../../package.json' with { type: 'json' };

const config = loadConfig(process.env);
const db = openDatabase(config.databasePath);
const state = schemaState(db);
if (state.kind !== 'current') {
  console.error(
    state.kind === 'newer'
      ? `schema_newer: the database is at ${state.found}; this release knows ${schemaVersion}. Use a newer release.`
      : `schema_behind: the database is at ${state.found}; run setup to migrate to ${schemaVersion}.`,
  );
  process.exit(1);
}
const app = wire({
  db,
  dataDir: config.dataDir,
  version: pkg.version,
  allowedHosts: [config.origin.host, `127.0.0.1:${config.listenPort}`],
  origin: config.origin,
  access: config.access,
  ...(config.oidc && { oidc: config.oidc }),
});
await app.listen({ host: config.listenHost, port: config.listenPort });
console.log(
  `Beetle Design backend ${pkg.version} on ${config.listenHost}:${config.listenPort}, origin ${config.origin.origin}, ${config.access} access`,
);
const stop = () =>
  void app.close().then(() => {
    db.close();
    process.exit(0);
  });
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
