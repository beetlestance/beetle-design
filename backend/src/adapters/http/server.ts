import { createHash } from 'node:crypto';
import type { BlockList } from 'node:net';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { ProjectStore } from '../../ports/project-store.js';
import type { UploadDeps } from '../../application/deps.js';
import type { ReviewStore } from '../../ports/review-store.js';
import type { ProjectRemoval } from '../../ports/project-removal.js';
import { removedFiles } from '../../application/removed-files.js';
import { tokenCreatesPerMinute, tokenRoutes } from './token-routes.js';
import type { DesignDeps } from '../../application/design.js';
import { projectRoutes } from './project-routes.js';
import { projectSettingsRoutes } from './project-settings-routes.js';
import { reviewRoutes } from './review-routes.js';
import { uploadRoutes } from './upload-routes.js';
import { viewerRoutes } from './viewer-routes.js';
import { activityRoutes } from './activity-routes.js';
import { sessions, type SessionOptions } from './session/index.js';
import { client } from './session/accounts.js';
import { forwardedClient } from './client-address.js';
import { clientErrorHandler, sendRefusal } from './http-errors.js';
import { checkRawHeaders, maxHeaderBytes } from './raw-headers.js';
import type { Importer } from '../../ports/importer.js';
import { importPath, importRoutes, importTimeout } from './import-routes.js';
import { stagedImports } from '../../application/staged-imports.js';
import { limitTimes } from './body-deadline.js';
import { compareRoutes } from './compare-routes.js';
import { comparisons } from '../../application/compare-revisions.js';
import type { RegionService } from '../../application/changed-regions.js';
import type { LookApprovals } from '../../application/review.js';
import { cliRoutes } from './cli-routes.js';
import { commentExportRoutes } from './comment-export-routes.js';
import { installationRoutes } from './installation-routes.js';
import { screenshotRoutes } from './screenshot-routes.js';
import type { Clearing } from '../../application/clear-screenshots.js';
import { memberRoutes } from './member-routes.js';
import { organisationRoutes } from './organisation-routes.js';
import { auditRoutes } from './audit-routes.js';
import { serviceAccountRoutes } from './service-account-routes.js';
import { directoryOf, tokenIdsIn } from '../../domain/people.js';
import { serviceIdsIn } from '../../domain/machines.js';
import type { Editor } from '../../application/access-deps.js';
import { requireDeclaredAccess } from './route-access.js';
import { designRoutes } from './design-routes.js';
import { designDirectionRoutes } from './design-direction-routes.js';
import { designEditRoutes } from './design-edit-routes.js';
import { designReviewRoutes } from './design-review-routes.js';
import { designResultRoutes } from './design-result-routes.js';
import type { ResultStore } from '../../ports/result-store.js';
import { builderRoutes } from './design-app-routes.js';
import { sidesRoutes } from './sides-routes.js';
import { announcedLocks } from '../../application/announced.js';
import type { LiveFeed } from '../../application/live-feed.js';
import { liveRoutes } from './live-routes.js';
import { designLocks } from '../../application/design-locks.js';
import { mcpRoutes } from './agents/mcp-routes.js';
import { consentRoutes } from './oauth/consent-routes.js';
import { oauthRoutes } from './oauth/routes.js';
import type { OAuthStore } from '../../ports/oauth.js';
import { agentSkillRoutes } from './agents/skill-routes.js';
import type { DesignReviewStore } from '../../ports/design-review-store.js';
import type { SidesStore } from '../../ports/sides-store.js';
import type { DesignStore } from '../../ports/design-store.js';
import type { DirectionStore } from '../../ports/direction-store.js';

export interface ServerOptions {
  store: ProjectStore;
  designs: DesignStore;
  directions: DirectionStore;
  designReviews: DesignReviewStore;
  results: ResultStore;
  /** Who is listening for changes; the stores announce to it. */
  feed: LiveFeed;
  sides: SidesStore;
  version: string;
  oauth: OAuthStore;
  schema: number;
  /** Days the audit list is kept. */
  auditDays: number;
  /** Exact `Host` values accepted: the public origin's host and the internal listen address. */
  allowedHosts: readonly string[];
  /** Proxies whose `X-Forwarded-For` is believed; none unless the operator names them. */
  trustedProxies?: BlockList | undefined;
  uploads: UploadDeps;
  session: SessionOptions;
  reviews: ReviewStore;
  removal: ProjectRemoval;
  /** Which screenshots are kept, and clearing the rest. */
  clearing: Clearing;
  importer: Importer;
  /** Changed regions, one computation at a time, shared with the background comparisons. */
  regions: RegionService;
  /** Which approvals newer screenshots have ended. */
  looks: LookApprovals;
  /** A handoff's preview.html as the web build made it. */
  previewPage: string;
  /** The beetle-design command, with this installation's address in it. */
  cli: string;
  /** The OpenID Connect issuer and client of a network installation, for the Installation page. */
  provider?: { name: string; issuer: URL; clientId: string } | undefined;
}

const error = (code: string, message: string) => ({ error: code, message });

/** A comment's export reference: 10 hex digits (40 bits) of the SHA-256 of its id, so it never
    changes and two of a project's at most 50,000 comments share one with odds near 1 in 1,000. */
export const exportReference = (commentId: string): string =>
  `BD-${createHash('sha256').update(commentId).digest('hex').slice(0, 10)}`;

/**
 * Socket limits. Chunks are PUT bodies of up to 8 MiB. The published path is nginx, which
 * buffers a whole body before passing it on, but a client may also reach the listen address
 * directly or through a proxy that streams. So the whole-request limit is 5 minutes (`bodyTimeout`,
 * enforced per route by body-deadline.ts; Node's own `requestTimeout` is the import route's 30
 * minutes, whose socket may also stay quiet that long while the archive is unpacked): an 8 MiB
 * chunk then needs about 28 KB/s (≈ 230 kbit/s), and a slower link should send smaller pieces
 * (the protocol accepts any chunk up to 8 MiB). A connection that sends nothing for 30 s is
 * closed, unless a change that has arrived is worked on, which has the same 5 minutes. Headers must
 * arrive within 10 s, and 64 connections at once is far above what `push` (one request at a time)
 * and the web app need, while bounding slow-client attacks.
 */
export const serverLimits = {
  requestTimeout: importTimeout,
  bodyTimeout: 300_000,
  connectionTimeout: 30_000,
  headersTimeout: 10_000,
  keepAliveTimeout: 5_000,
  maxRequestsPerSocket: 1_000,
  maxConnections: 64,
  maxHeaderSize: maxHeaderBytes,
} as const;

/** Lookups of a person by email, and adds by one, each person's together. */
const lookupsPerMinute = 30;

type Sessions = ReturnType<typeof sessions>;

/** Who a change is by, for its audit row. */
const editorOf =
  (session: Sessions) =>
  (request: FastifyRequest): Editor => {
    const { actor, standing, address } = session.callerOf(request);
    return { actor, standing, address };
  };

/** The Installation page: who reaches the installation and how, members, service accounts,
    tokens and the audit list. */
function accessRoutes(scope: FastifyInstance, options: ServerOptions, session: Sessions, design: DesignDeps) {
  const { access, origin, mcpOrigin, people, now, newId, projects, tokens, transient } = options.session;
  const creates = transient.limiter('token-create', tokenCreatesPerMinute, 60_000);
  tokenRoutes(scope, {
    access: people,
    tokens,
    now,
    newId,
    editorOf: editorOf(session),
    allowCreate: async (actor) => creates.allow(actor),
  });
  consentRoutes(scope, {
    oauth: options.oauth,
    access: people,
    projects,
    now,
    newId,
    issuer: mcpOrigin.origin,
    editorOf: editorOf(session),
    allowCreate: async (actor) => creates.allow(actor),
  });
  const owner = () => people.owner();
  const screenshots = options.clearing;
  installationRoutes(scope, { access, origin, provider: options.provider, owner, screenshots });
  screenshotRoutes(scope, screenshots, editorOf(session));
  const lookups = transient.limiter('member-lookup', lookupsPerMinute, 60_000);
  const memberDeps = {
    access: people,
    projects,
    now,
    newId,
    mode: access,
    editorOf: editorOf(session),
    allowLookup: async (actor: string) => lookups.allow(actor),
  };
  memberRoutes(scope, memberDeps);
  const settings = { access: memberDeps, store: options.store, design, editorOf: memberDeps.editorOf };
  projectSettingsRoutes(scope, settings);
  organisationRoutes(scope, { ...memberDeps, standingOf: (request) => session.callerOf(request).standing });
  const { machines, machineTokens } = options.session;
  serviceAccountRoutes(scope, {
    access: people,
    machines,
    now,
    newId,
    issuer: machineTokens?.issuer,
    editorOf: editorOf(session),
  });
  auditRoutes(scope, { access: people, tokens, machines, now, auditDays: options.auditDays }, session.callerOf);
}

function compareDepsOf(options: ServerOptions) {
  return {
    store: options.store,
    compare: { projects: options.store, blobs: options.uploads.blobs, comparisons: comparisons() },
    regions: {
      projects: options.store,
      regions: options.regions,
    },
  };
}

/** Designs' reads and edits share one set of screen locks (in memory: one instance). */
const designDepsOf = (options: ServerOptions) => ({
  designs: options.designs,
  directions: options.directions,
  blobs: options.uploads.blobs,
  runtime: options.uploads.runtime,
  locks: announcedLocks(designLocks(), options.feed),
});

interface BrowserDeps {
  compareDeps: ReturnType<typeof compareDepsOf>;
  exportDeps: Parameters<typeof commentExportRoutes>[1];
  designDeps: Parameters<typeof designRoutes>[1];
}

/** Browser routes: every one needs a session (decision 015), or a token the route admits. */
function browserRoutes(
  scope: FastifyInstance,
  options: ServerOptions,
  session: ReturnType<typeof sessions>,
  { compareDeps, exportDeps, designDeps }: BrowserDeps,
): void {
  const { directory } = exportDeps;
  scope.addHook('onRequest', session.guard);
  const list = {
    projects: options.store,
    reviews: options.reviews,
    blobs: options.uploads.blobs,
    designs: options.designs,
    designReviews: options.designReviews,
    results: options.results,
    runtime: clockOf(options.uploads),
    looks: options.looks,
  };
  const standingOf = (request: FastifyRequest) => session.callerOf(request).standing;
  const files = removedFiles(options.uploads);
  scope.addHook('onClose', () => files.stop());
  projectRoutes(scope, {
    list,
    removal: { ...options.uploads, removal: options.removal, files },
    projects: options.session.projects,
    callerOf: session.callerOf,
    editorOf: editorOf(session),
  });
  viewerRoutes(scope, options.store, options.uploads.blobs, standingOf);
  compareRoutes(scope, compareDeps);
  liveRoutes(scope, options, session);
  activityRoutes(scope, options.uploads, { standingOf, projects: options.session.projects });
  commentExportRoutes(scope, exportDeps);
  designRoutes(scope, designDeps, directory);
  agentSkillRoutes(scope, options.session.origin.origin, options.session.mcpOrigin.origin);
  accessRoutes(scope, options, session, designDeps);
}

const reviewStores = ({ designReviews, results }: ServerOptions) => ({ designReviews, results });

/** A design's comments and decisions, and its directions. */
function judgingRoutes(
  app: FastifyInstance,
  deps: Parameters<typeof designDirectionRoutes>[1] &
    Parameters<typeof designReviewRoutes>[1] &
    Parameters<typeof designResultRoutes>[1],
  session: Sessions,
) {
  designReviewRoutes(app, deps, session);
  designResultRoutes(app, deps, session);
  designDirectionRoutes(app, deps, session);
}

/** What a handoff names: where people and programs reach this installation, and its preview's page. */
const handoffSettings = ({ session: { origin, mcpOrigin }, previewPage }: ServerOptions) => ({
  viewer: origin.origin,
  programs: mcpOrigin.origin,
  previewPage,
});

/** The HTTP API under /api/v1, MCP at /mcp and its sign-in under /oauth and /.well-known. Every
    response is `no-store`, but those that say otherwise (a picture by its hash, a design's review, a revision). */
const clockOf = ({ runtime }: ServerOptions['uploads']) => ({
  now: () => runtime.now(),
  newId: () => runtime.newId(),
});

/** Where projects and organisations are, for judging where an upload goes. */
const placesOf =
  ({ session: { projects, people } }: ServerOptions) =>
  async () => ({ projects: await projects(), organisations: await people.organisations() });

/** Answered to anyone: whether it is up, and the command, which is this repository's code. */
/** Sessions for this server, asked again before any route's own preHandler, once a write's body
    has arrived. */
function sessionsFor(app: FastifyInstance, { session: options, trustedProxies }: ServerOptions): Sessions {
  readClientAddress(app, trustedProxies);
  const session = sessions(options);
  app.addHook('preHandler', session.recheck);
  return session;
}

/** Behind trusted proxies, the visitor's address goes where every limit, session and audit row
    reads it (`client`), before any of them does. */
function readClientAddress(app: FastifyInstance, trusted: BlockList | undefined): void {
  if (!trusted) return;
  app.addHook('onRequest', async (request) => {
    const header = request.headers['x-forwarded-for'];
    const hops = Array.isArray(header) ? header.join(',') : header;
    request.headers['x-real-ip'] = forwardedClient(client(request), hops, trusted);
  });
}

function openRoutes(app: FastifyInstance, { version, schema, cli }: ServerOptions): void {
  app.get('/api/v1/health', async () => ({ status: 'ok' as const, version, schema }));
  cliRoutes(app, cli);
}

const guardsOf = ({ guard, callerOf, refused }: Sessions) => ({ guard, callerOf, refused });

export function buildServer(options: ServerOptions): FastifyInstance {
  const app = Fastify({
    logger: false,
    bodyLimit: 1024 * 1024,
    // Ids of 200 characters, each at most three once encoded.
    routerOptions: { maxParamLength: 600 },
    requestTimeout: serverLimits.requestTimeout,
    connectionTimeout: serverLimits.connectionTimeout,
    keepAliveTimeout: serverLimits.keepAliveTimeout,
    maxRequestsPerSocket: serverLimits.maxRequestsPerSocket,
    http: { maxHeaderSize: serverLimits.maxHeaderSize, headersTimeout: serverLimits.headersTimeout },
    clientErrorHandler,
    frameworkErrors: sendRefusal,
  });
  app.server.maxConnections = serverLimits.maxConnections;
  // Every route declares what it needs (route-access.ts); an undeclared one fails here.
  requireDeclaredAccess(app);
  const hosts = new Set(options.allowedHosts);

  // An exact Host check blocks DNS rebinding: a page on another name cannot read this API.
  // Node keeps only the first of repeated Host headers, so repeats are refused from the raw list.
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const refused = checkRawHeaders(request.raw.rawHeaders);
    if (refused) return reply.code(refused.status).send(error(refused.error, refused.message));
    if (!hosts.has(request.headers.host ?? '')) {
      return reply.code(403).send(error('host_not_allowed', 'This installation does not answer to that host name.'));
    }
    return undefined;
  });

  limitTimes(app, serverLimits.bodyTimeout, importPath);
  openRoutes(app, options);
  const session = sessionsFor(app, options);
  const compareDeps = compareDepsOf(options);
  const { people, tokens, machines } = options.session;
  const reviewDeps = {
    projects: options.store,
    reviews: options.reviews,
    looks: options.looks,
    blobs: options.uploads.blobs,
    ...clockOf(options.uploads),
    directory: async (actors: Iterable<string>) => {
      const named = [...actors];
      return directoryOf(
        await people.users(),
        await tokens.named(tokenIdsIn(named)),
        await machines.named(serviceIdsIn(named)),
      );
    },
  };
  const designDeps = { ...designDepsOf(options), random: Math.random, viewer: options.session.origin.origin };
  const shared = { ...reviewDeps, ...designDeps, ...reviewStores(options) };
  const exportDeps = { ...shared, reference: exportReference, origin: options.session.origin.origin };
  app.register(async (scope) => session.routes(scope));
  app.register(async (scope) => browserRoutes(scope, options, session, { compareDeps, exportDeps, designDeps }));
  const credentials = { ...guardsOf(session), places: placesOf(options) };
  uploadRoutes(app, options.uploads, credentials);
  const staged = stagedImports((context, error) => options.uploads.runtime.report(context, error));
  const imports = { ...options.uploads, importer: options.importer, importing: { busy: false }, staged };
  importRoutes(app, imports, credentials);
  reviewRoutes(app, reviewDeps, session);
  designEditRoutes(app, designDeps, credentials);
  const designReviewDeps = { ...designDeps, ...reviewStores(options), directory: reviewDeps.directory };
  judgingRoutes(app, designReviewDeps, session);
  const { origin, mcpOrigin, now, newId, transient } = options.session;
  sidesRoutes(app, { sides: options.sides }, session);
  builderRoutes(app, { ...designReviewDeps, ...handoffSettings(options) }, session);
  oauthRoutes(app, { origin, mcpOrigin, oauth: options.oauth, access: people, transient, now, newId });
  mcpRoutes(app, { version: options.version, origin: origin.origin, mcpOrigin: mcpOrigin.origin, session });

  app.setNotFoundHandler(async (_request, reply) => reply.code(404).send(error('not_found', 'No such API operation.')));
  // Fixed codes and sentences only: no exception text, path or stack reaches a client.
  app.setErrorHandler(async (failure, request, reply) => sendRefusal(failure, request, reply));
  return app;
}
