/* POST /api/v1/imports/{format}: a .zip body streamed to staging, unpacked and converted on the
   server, then published through the upload path (decision 020); POST /api/v1/imports/staged/{id}
   publishes a dry run kept with keep=true. The upload routes' credentials. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { importArchive, publishStaged, type ImportDeps, type ImportRequest } from '../../application/import-archive.js';
import { importFormats, type ImportFormat } from '../../ports/importer.js';
import { tooLarge } from '../imports/fs-importer.js';
import { namedVersionPattern } from './handoff-routes.js';
import { projectIdPattern } from './params.js';
import { uploadCredentials } from './upload-routes.js';
import { allowUpload, organisationFor, publisherOf, type UploadSession } from './upload-access.js';

/** Receiving and unpacking 4 GiB needs far longer than other requests: 30 minutes, socket idle included. */
export const importTimeout = 30 * 60 * 1000;
export const importPath = '/api/v1/imports/';

type Query = Record<string, unknown>;
const error = (code: string, message: string) => ({ error: code, message });
const refuse = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.code(status).send(error(code, message));

// eslint-disable-next-line no-control-regex
const control = /[\u0000-\u001f\u007f]/;

/** Each query option's rule and the sentence a value that breaks it gets. Every option is optional. */
const options = {
  project: {
    valid: (v: string) => projectIdPattern.test(v),
    problem: 'project must be 1 to 200 letters, digits, dots, colons, dashes or underscores.',
  },
  design: {
    valid: (v: string) => namedVersionPattern.test(v),
    problem: 'design must be a named version: its name, such as v3, or its id.',
  },
  revision: {
    valid: (v: string) => v.length <= 120 && !control.test(v),
    problem: 'revision must be 1 to 120 characters with no control characters.',
  },
  organisation: {
    valid: (v: string) => /^[A-Za-z0-9_-]{1,64}$/.test(v),
    problem: 'organisation must be an organisation id.',
  },
  dryRun: { valid: (v: string) => v === 'true' || v === 'false', problem: 'dryRun must be true or false.' },
  keep: { valid: (v: string) => v === 'true' || v === 'false', problem: 'keep must be true or false.' },
} as const;

type Options = Partial<Record<keyof typeof options, string>>;

/** The query's options, or the first problem; a repeated or empty option is a mistake. */
function readOptions(query: Query): Options | string {
  const found: Options = {};
  for (const [key, rule] of Object.entries(options) as [
    keyof typeof options,
    (typeof options)[keyof typeof options],
  ][]) {
    const value = query[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.length === 0 || !rule.valid(value)) return rule.problem;
    found[key] = value;
  }
  return found;
}

function parse(format: string, query: Query): ImportRequest | string {
  if (!(importFormats as readonly string[]).includes(format))
    return `The format must be one of ${importFormats.join(', ')}.`;
  const found = readOptions(query);
  if (typeof found === 'string') return found;
  const { dryRun, keep, ...rest } = found;
  return { format: format as ImportFormat, dryRun: dryRun === 'true', keep: keep === 'true', ...rest };
}

const isStream = (body: unknown): body is AsyncIterable<Uint8Array> =>
  typeof body === 'object' && body !== null && Symbol.asyncIterator in body;

type Import = FastifyRequest<{ Params: { format: string } }>;

async function handle(deps: ImportDeps, session: UploadSession, request: Import, reply: FastifyReply) {
  const parsed = parse(request.params.format, request.query as Query);
  if (typeof parsed === 'string') return refuse(reply, 400, 'invalid_request', parsed);
  const limit = deps.importer.archiveBytes;
  const declared = Number(request.headers['content-length'] ?? 0);
  if (declared > limit) {
    const { status, error: code, message } = tooLarge(limit).failure;
    return refuse(reply.header('Connection', 'close'), status, code, message);
  }
  if (!isStream(request.body))
    return refuse(reply, 415, 'unsupported_media_type', 'Send the archive as application/zip.');
  const organisation = organisationFor(request);
  const outcome = await importArchive(deps, request.body, {
    ...parsed,
    ...(organisation !== null && { organisation }),
    by: publisherOf(session.callerOf(request)),
  });
  if (!outcome.ok) {
    // An unread body is dropped with the connection rather than read to the end.
    if (!request.raw.complete) reply.header('Connection', 'close');
    return refuse(reply, outcome.failure.status, outcome.failure.error, outcome.failure.message);
  }
  return reply.code(outcome.value.dryRun ? 200 : 202).send(outcome.value);
}

/** POST /api/v1/imports/staged/{id}: publishes a kept dry run; no body. */
async function handleStaged(
  deps: ImportDeps,
  session: UploadSession,
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const { id } = request.params;
  if (!/^[0-9a-f]{32}$/.test(id)) return refuse(reply, 400, 'invalid_request', 'Need a staged import id.');
  const by = publisherOf(session.callerOf(request));
  const outcome = await publishStaged(deps, id, { by, organisation: organisationFor(request) });
  if (!outcome.ok) return refuse(reply, outcome.failure.status, outcome.failure.error, outcome.failure.message);
  return reply.code(202).send(outcome.value);
}

const text = (value: unknown) => (typeof value === 'string' ? value : null);

/** Where an import goes: what it names, or what its kept check did. */
async function destination(deps: ImportDeps, session: UploadSession, request: FastifyRequest) {
  const { id } = request.params as { id?: string };
  if (id === undefined) {
    const { project, organisation } = request.query as Query;
    return { project: text(project), organisation: text(organisation) };
  }
  const found = /^[0-9a-f]{32}$/.test(id) ? await deps.staged.find(id, deps.runtime.now()) : undefined;
  // Another's check says nothing about where it goes.
  const mine = found?.ok && found.value.by === session.callerOf(request).actor;
  const to = mine ? found.value.to : {};
  return { project: to.project ?? null, organisation: to.organisation ?? null };
}

export function importRoutes(app: FastifyInstance, deps: ImportDeps, session: UploadSession): void {
  app.register(async (scope) => {
    // The body is the request stream itself: importArchive stores it as it arrives, never in memory.
    scope.addContentTypeParser('application/zip', (_request, payload, done) => done(null, payload));
    scope.addHook('onRequest', uploadCredentials(session.guard));
    scope.addHook('preHandler', async (request, reply) => {
      // A refusal leaves the archive unread, so the connection goes with it.
      return allowUpload(session, request, reply, { ...(await destination(deps, session, request)), close: true });
    });
    // The socket may stay quiet that long while the archive is unpacked. (Injected test requests have no socket timer.)
    scope.addHook('onRequest', async (request) => void request.raw.socket?.setTimeout?.(importTimeout));
    scope.post<{ Params: { format: string } }>(
      `${importPath}:format`,
      { bodyLimit: deps.importer.archiveBytes },
      (request, reply) => handle(deps, session, request, reply),
    );
    scope.post<{ Params: { id: string } }>(`${importPath}staged/:id`, (request, reply) =>
      handleStaged(deps, session, request, reply),
    );
  });
}
