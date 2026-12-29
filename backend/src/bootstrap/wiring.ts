/* Builds the server from a migrated database (SQLite, or the stores bootstrap/database.ts chose)
   and the data folder; shared by main and tests. */
import { renderQueue } from './render-queue.js';
import { createHmac } from 'node:crypto';
import type { BlockList } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { buildServer } from '../adapters/http/server.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../adapters/images/sharp-images.js';
import { oidcClient, type OidcSettings, type OidcClient } from '../adapters/http/session/oidc-client.js';
import { machineVerifier } from '../adapters/http/session/machine-keys.js';
import { fsImporter } from '../adapters/imports/fs-importer.js';
import { memoryState } from '../adapters/transient/memory-state.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { TransientState } from '../ports/transient-state.js';
import type { Images, Rasters } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';
import { systemRuntime } from './runtime.js';
import type { SealJob } from '../application/deps.js';
import { regionService, type RegionService } from '../application/changed-regions.js';
import { lookApprovals, type Looks } from '../application/look-approvals.js';
import { lookQueue } from '../application/look-queue.js';
import { screenshotClearing, type Clearing } from '../application/clear-screenshots.js';
import { sqliteStores, type DataStores } from './stores.js';
import { announcedDesigns, announcedDirections, announcedResults, announcedReviews } from '../application/announced.js';
import { liveFeed, type LiveFeed } from '../application/live-feed.js';

type Jobs = Map<string, SealJob>;

interface WiringOptions {
  dataDir: string;
  /** Where committed blobs go; the data volume by default (`bootstrap/blob-store.ts` chooses). */
  blobs?: BlobStore;
  /** Pending sign-ins and rate limits; process memory by default (`bootstrap/transient-state.ts` chooses). */
  transient?: TransientState;
  version: string;
  /** A handoff's preview.html as the web build made it (`bootstrap/preview-page.ts`). */
  previewPage: string;
  /** The beetle-design command with this installation's address (`bootstrap/cli-file.ts`). */
  cli: string;
  allowedHosts: readonly string[];
  /** `BEETLE_DESIGN_TRUSTED_PROXIES`; none by default. */
  trustedProxies?: BlockList;
  runtime?: Runtime;
  images?: Images;
  rasters?: Rasters;
  /** The address people open; defaults to http:// and the first allowed host. */
  origin?: URL;
  /** `BEETLE_DESIGN_MCP_ORIGIN`, the address programs use; the origin by default. */
  mcpOrigin?: URL;
  access?: 'local' | 'network';
  oidc?: OidcSettings;
  loginClient?: OidcClient;
  /** `BEETLE_DESIGN_AUDIT_DAYS`; 180 by default. */
  auditDays?: number;
  /** The most bytes one imported archive may have; tests lower it. */
  archiveBytes?: number;
  /** The clearing the entry point also runs with the sweep; made here otherwise. */
  clearing?: Clearing;
}

/** A migrated SQLite database, or the stores the entry point opened. */
export type Wiring = WiringOptions & ({ db: DatabaseSync } | { stores: DataStores });

/** What people read: the name set for the provider, or its host. */
const providerName = ({ name, issuer }: NonNullable<Wiring['oidc']>) => name ?? issuer.host;
const shownProvider = (oidc: NonNullable<Wiring['oidc']>) => ({
  name: providerName(oidc),
  issuer: oidc.issuer,
  clientId: oidc.clientId,
});

/** Network sign-in, when the installation is on the network and has an issuer. */
const oidcLogin = (options: Wiring) =>
  options.access === 'network' &&
  options.oidc && {
    client: options.loginClient ?? oidcClient(options.oidc),
    ownerEmail: options.oidc.ownerEmail,
    provider: providerName(options.oidc),
    sessionKey: JSON.stringify([options.oidc.issuer.href, options.oidc.clientId]),
    emailHash: emailHashOf(options.oidc.clientSecret),
  };

/** Keyed with the client secret, so a refused email cannot be guessed from the database alone. */
const emailHashOf = (secret: string) => (email: string) =>
  createHmac('sha256', secret).update(`refused-email\n${email}`, 'utf8').digest('hex').slice(0, 32);

/** Service accounts are on only on a network installation with an API audience of its own. */
function machinesOf(options: Wiring, stores: DataStores, runtime: Runtime) {
  const { machines } = stores;
  const settings = options.access === 'network' ? options.oidc : undefined;
  const audience = settings?.apiAudience;
  if (!settings || !audience || audience === settings.clientId) return { machines };
  return { machines, machineTokens: machineVerifier(settings, audience, () => runtime.now()) };
}

/** The blob store the entry point chose, else the data volume. */
const blobsOf = (options: Wiring) => options.blobs ?? fsBlobStore(options.dataDir);

/** The state the entry point chose for pending sign-ins and rate limits, else process memory. */
const transientOf = (options: Wiring, runtime: Runtime) =>
  options.transient ?? memoryState(() => runtime.now().getTime());

/** The stores whose writes open pages show, telling them of each. */
const announcing = (stores: DataStores, feed: LiveFeed): DataStores => ({
  ...stores,
  designs: announcedDesigns(stores.designs, feed),
  directions: announcedDirections(stores.directions, feed),
  designReviews: announcedReviews(stores.designReviews, feed),
  results: announcedResults(stores.results, feed),
});

/** The stores the entry point opened, else the SQLite database's. */
const storesOf = (options: Wiring) => ('stores' in options ? options.stores : sqliteStores(options.db));

const auditDaysOf = (options: Wiring) => options.auditDays ?? 180;

/** Clearing of old screenshots over these stores. */
export const clearingOf = (stores: DataStores, blobs: BlobStore, runtime: Runtime = systemRuntime) =>
  screenshotClearing({
    screenshots: stores.screenshots,
    projects: stores.projects,
    reviews: stores.reviews,
    uploads: stores.uploads,
    blobs,
    now: () => runtime.now(),
    newId: () => runtime.newId(),
    report: (context, error) => runtime.report(context, error),
  });

/** Which approvals newer screenshots have ended, compared in the background with `regions`; it
    waits while an upload is being checked. */
function looksOf(
  stores: DataStores,
  { blobs, runtime, regions, jobs }: { blobs: BlobStore; runtime: Runtime; regions: RegionService; jobs: Jobs },
) {
  const report = (context: string, error: unknown) => runtime.report(context, error);
  const busy = () => [...jobs.values()].some((job) => !job.failed);
  const queue = lookQueue({ verdicts: stores.verdicts, regions, busy, now: () => runtime.now(), report });
  return lookApprovals({ projects: stores.projects, reviews: stores.reviews, blobs, queue, report });
}

/** Screenshots never compared, such as after a restart or an upgrade, are looked for once
    listening; closing stops that and the renders. */
/** The designs worked on last, whose missing results and pictures are made at a start. */
const REDRAWN = 5;

/** A release that draws or checks differently leaves nothing saved that fits; what still fits is not made again. */
async function redraw(projects: Pick<DataStores['projects'], 'list'>, renders: Renders) {
  const designs = (await projects.list()).filter((p) => p.kind === 'design').slice(0, REDRAWN);
  for (const { id } of designs) renders.enqueue(id);
}

type Renders = Pick<ReturnType<typeof renderQueue>, 'enqueue' | 'close'>;
function inBackground(server: ReturnType<typeof buildServer>, stores: DataStores, renders: Renders, looks: Looks) {
  server.addHook('onReady', async () => {
    void looks.lookAll();
    redraw(stores.projects, renders).catch(() => console.error('Preparing the pictures of designs failed.'));
  });
  server.addHook('onClose', async () => {
    renders.close();
    await looks.stop();
  });
}

/** The web origin people open, and the address programs use. */
function originsOf(options: Wiring) {
  const origin = options.origin ?? new URL(`http://${options.allowedHosts[0] ?? '127.0.0.1'}`);
  return { origin, mcpOrigin: options.mcpOrigin ?? origin };
}

export function wire(options: Wiring) {
  const runtime = options.runtime ?? systemRuntime;
  const sharp = sharpImages();
  const feed = liveFeed();
  const stores = announcing(storesOf(options), feed);
  const oidc = oidcLogin(options);
  const blobs = blobsOf(options);
  const queue = renderQueue(options.dataDir, { ...stores, blobs, runtime });
  stores.results.render = queue;
  const { append } = stores.designs;
  const { use } = stores.directions;
  stores.designs.append = async (...args) => {
    const result = await append(...args);
    if (result === 'appended') queue.enqueue(args[0]);
    return result;
  };
  stores.directions.use = async (...args) => {
    const result = await use(...args);
    if (result === 'used') queue.enqueue(args[0]);
    return result;
  };
  const clearing = options.clearing ?? clearingOf(stores, blobs, runtime);
  const jobs: Jobs = new Map();
  const regions = regionService({ blobs, rasters: options.rasters ?? sharp });
  const looks = looksOf(stores, { blobs, runtime, regions, jobs });
  const server = buildServer({
    clearing,
    regions,
    looks,
    session: {
      store: stores.sessions,
      ...originsOf(options),
      access: options.access ?? 'local',
      people: stores.access,
      tokens: stores.tokens,
      ...machinesOf(options, stores, runtime),
      projects: async () =>
        (await stores.projects.list()).map(({ id, name, organisation }) => ({ id, name, organisation })),
      transient: transientOf(options, runtime),
      ...(oidc && { oidc }),
      now: () => runtime.now(),
      newId: () => runtime.newId(),
    },
    store: stores.projects,
    oauth: stores.oauth,
    designs: stores.designs,
    directions: stores.directions,
    designReviews: stores.designReviews,
    results: stores.results,
    feed,
    sides: stores.sides,
    version: options.version,
    previewPage: options.previewPage,
    cli: options.cli,
    auditDays: auditDaysOf(options),
    schema: stores.schema,
    allowedHosts: options.allowedHosts,
    trustedProxies: options.trustedProxies,
    reviews: stores.reviews,
    removal: stores.removal,
    importer: fsImporter(options.dataDir, options.version, options.archiveBytes),
    ...(oidc && options.oidc && { provider: shownProvider(options.oidc) }),
    uploads: {
      uploads: stores.uploads,
      designs: stores.designs,
      blobs,
      published: (project) => {
        void clearing.run();
        void looks.look(project);
      },
      images: options.images ?? sharp,
      runtime,
      jobs,
    },
  });
  inBackground(server, stores, queue, looks);
  return server;
}
