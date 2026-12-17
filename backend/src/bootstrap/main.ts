/* Backend entry: prepares the data volume and database (decision 020), then listens. */
import { loadConfig } from './config.js';
import { prepare } from './prepare.js';
import { wire } from './wiring.js';
import { describeBlobs, openBlobStore } from './blob-store.js';
import { sweepImports } from '../adapters/imports/fs-importer.js';
import pkg from '../../package.json' with { type: 'json' };

const config = loadConfig(process.env);
const blobs = await openBlobStore(config).catch((error: unknown) => {
  // Configured storage that does not answer: stop with the bucket and the error code.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
console.log(describeBlobs(config));
const db = await prepare({ ...config, blobs }).catch((error: unknown) => {
  // A database from a newer release, or a failed migration step: stop with the reason.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
// An import a crash interrupted left its staging folder; nothing else can be using it yet.
await sweepImports(config.dataDir);
const app = wire({
  db,
  dataDir: config.dataDir,
  blobs,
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
