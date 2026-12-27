/* Backend entry: prepares the data volume and database (decision 020), then listens. */
import { loadConfig } from './config.js';
import { describeDatabase, openStores } from './database.js';
import { clearingOf, wire } from './wiring.js';
import { describeBlobs, openBlobStore } from './blob-store.js';
import { openTransientState } from './transient-state.js';
import { sweepImports } from '../adapters/imports/fs-importer.js';
import { readCli } from './cli-file.js';
import { readPreviewPage } from './preview-page.js';
import { systemRuntime } from './runtime.js';
import { startUnusedSweep } from './unused-sweep.js';
import { auditCutoff } from '../application/audit-list.js';
import { prepareReviews } from '../application/prepare-reviews.js';
import { recordExpired } from '../application/token-auth.js';
import { purgeSignIns } from '../application/oauth-clients.js';
import pkg from '../../package.json' with { type: 'json' };

const config = loadConfig(process.env);
const [previewPage, cli] = await Promise.all([
  readPreviewPage(config.previewFile),
  readCli(config.cliFile, config.mcpOrigin.origin),
]).catch((error: unknown) => {
  // An incomplete build: stop with the file it lacks.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
const blobs = await openBlobStore(config).catch((error: unknown) => {
  // Configured storage that does not answer: stop with the bucket and the error code.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
console.log(describeBlobs(config));
const transient = await openTransientState(config).catch((error: unknown) => {
  // Configured Redis that does not answer: stop with the setting, the host and the error code.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
console.log(transient.describe());
console.log(describeDatabase(config));
const stores = await openStores({ ...config, blobs }).catch((error: unknown) => {
  // Configured PostgreSQL that does not answer, a database from a newer release, or a failed
  // migration step: stop with the reason, never the URL.
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
// An import a crash interrupted left its staging folder; nothing else can be using it yet.
await sweepImports(config.dataDir);
const clearing = clearingOf(stores, blobs);
const app = wire({
  stores,
  clearing,
  dataDir: config.dataDir,
  blobs,
  transient,
  version: pkg.version,
  previewPage,
  cli,
  allowedHosts: [config.origin.host, config.mcpOrigin.host, `127.0.0.1:${config.listenPort}`],
  origin: config.origin,
  mcpOrigin: config.mcpOrigin,
  access: config.access,
  ...(config.trustedProxies && { trustedProxies: config.trustedProxies }),
  auditDays: config.auditDays,
  ...(config.oidc && { oidc: config.oidc }),
});
if (config.oidc?.apiAudience)
  console.log(
    config.oidc.apiAudience === config.oidc.clientId
      ? 'Service accounts are off: BEETLE_DESIGN_OIDC_API_AUDIENCE must differ from BEETLE_DESIGN_OIDC_CLIENT_ID.'
      : 'Service accounts are on.',
  );
await app.listen({ host: config.listenHost, port: config.listenPort });
console.log(
  `Beetle Design backend ${pkg.version} on ${config.listenHost}:${config.listenPort}, origin ${config.origin.origin}, ${config.access} access`,
);
// The first review anyone opens would else wait for what this works out.
let stopping = false;
const preparing = Date.now();
void prepareReviews({ ...stores, blobs, runtime: systemRuntime }, () => stopping)
  .then((designs) => console.log(JSON.stringify({ event: 'reviews_prepared', designs, ms: Date.now() - preparing })))
  .catch((error: unknown) =>
    console.error(JSON.stringify({ event: 'reviews_prepared', failed: String((error as Error)?.name ?? error) })),
  );
// Unused stored files and staging go after the retention; the first run starts in 30 seconds.
// Old screenshots that are due are cleared before each run.
const sweep = startUnusedSweep(
  { uploads: stores.uploads, records: stores.unusedBlobs, blobs, now: systemRuntime.now },
  config.blobRetentionDays,
  clearing.run,
);
// At start and then daily: the audit row of each token that has expired, and audit rows past the
// retention go; they are never read meanwhile. Expired MCP sign-ins and unused clients go too.
const purgeAudit = () =>
  void recordExpired({ tokens: stores.tokens, ...systemRuntime })
    .then(() => stores.access.purgeAudit(auditCutoff(systemRuntime.now(), config.auditDays)))
    .then(() => purgeSignIns(stores.oauth, systemRuntime.now()))
    .catch((error: unknown) =>
      console.error(`Purging the audit list failed: ${String((error as Error)?.name ?? error)}`),
    );
purgeAudit();
const auditTimer = setInterval(purgeAudit, 24 * 3_600_000);
auditTimer.unref();
const stop = () => {
  stopping = true;
  void app
    .close()
    .then(() => clearInterval(auditTimer))
    .then(() => Promise.all([clearing.stop(), sweep.stop()]))
    .then(() => transient.close())
    .catch((error: unknown) => console.error(`Closing Redis failed: ${String((error as Error)?.name ?? error)}`))
    .finally(() =>
      stores
        .close()
        .catch((error: unknown) =>
          console.error(`Closing the database failed: ${String((error as Error)?.name ?? error)}`),
        )
        .finally(() => process.exit(0)),
    );
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
