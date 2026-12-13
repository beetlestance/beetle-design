/* Backend entry: refuses to start unless setup has migrated the database to this release. */
import { readConfig } from './config.js';
import { openDatabase, schemaState } from '../adapters/sqlite/database.js';
import { schemaVersion } from '../adapters/sqlite/migrations.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { buildServer } from '../adapters/http/server.js';
import pkg from '../../package.json' with { type: 'json' };

const config = readConfig(process.env);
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
const app = buildServer({
  store: sqliteProjectStore(db),
  version: pkg.version,
  schema: schemaVersion,
  allowedHosts: [config.origin.host, `127.0.0.1:${config.listenPort}`],
});
await app.listen({ host: config.listenHost, port: config.listenPort });
console.log(
  `Beetle Design backend ${pkg.version} on ${config.listenHost}:${config.listenPort}, origin ${config.origin.origin}`,
);
const stop = () =>
  void app.close().then(() => {
    db.close();
    process.exit(0);
  });
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
