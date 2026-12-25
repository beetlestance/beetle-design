/* Where a session or a token may upload, import or create a design (route-access.ts, `route`
   scope): into a project it is Admin of, or as a new project into an organisation it is Admin of.
   The Owner and installation Admins may anywhere. The answer says which organisation the upload is
   for, and publishing refuses when its project is in another one by then. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Publisher } from '../../application/publisher.js';
import { runsInstallation, type Organisation, type ProjectRef, type Standing } from '../../domain/access.js';
import { forbiddenRole, noOrganisation, noProject, projectRefusal, type AccessRefusal } from './route-access.js';
import type { Caller } from './session/index.js';

/** Where things are now: what a destination is judged against. */
export interface Places {
  projects: ProjectRef[];
  organisations: Organisation[];
}

export interface UploadSession {
  guard: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  callerOf: (request: FastifyRequest) => Caller;
  /** Records a token's use that the route refused. */
  refused: (request: FastifyRequest, refusal: AccessRefusal) => Promise<void>;
  places: () => Promise<Places>;
}

interface Destination {
  project: string | null;
  /** As asked for, or for an upload already started, as it was stored. */
  organisation?: string | null;
  /** The request is about an upload already started, named by id. */
  upload?: boolean;
  close?: boolean;
}

/** The organisation the upload is for (null: the oldest, when the project is new), or why not. */
type Verdict = { organisation: string | null } | { refused: AccessRefusal };

const noUpload: AccessRefusal = { status: 404, error: 'upload_not_found', message: 'No such upload; start a new one.' };

const adminOf = (standing: Standing, organisation: string | null | undefined): boolean =>
  !!organisation && standing.organisations.get(organisation) === 'admin';

/** The organisation an upload was started for counts only while its project is not there yet or
    is still in it: a project that moved takes its uploads with it. */
export function stillFor(
  project: string | null,
  organisation: string | null,
  where: (project: string) => string | undefined,
): string | null {
  const at = project === null ? undefined : where(project);
  return at === undefined || at === organisation ? organisation : null;
}

/** An upload already started: who may write its project, or is Admin of where it was to go. */
function startedRefusal(standing: Standing, places: Places, to: Destination): AccessRefusal | undefined {
  const { project } = to;
  const where = (id: string) => places.projects.find((found) => found.id === id)?.organisation;
  const organisation = stillFor(project, to.organisation ?? null, where);
  if (runsInstallation(standing) || adminOf(standing, organisation)) return undefined;
  if (project === null) return noUpload;
  const refused = projectRefusal(standing, project, 'write');
  return refused === noProject ? noUpload : refused;
}

/** A new project, or one the bundle's manifest will name. */
function newProject(standing: Standing, { organisations }: Places, to: Destination): Verdict {
  const named = to.organisation ?? null;
  const exists = organisations.some((o) => o.id === named);
  if (runsInstallation(standing))
    return named === null || exists ? { organisation: named } : { refused: noOrganisation };
  return ownOrganisation(standing, organisations, to);
}

/** Where an organisation's Admin, who does not run the installation, may make a project. */
function ownOrganisation(standing: Standing, organisations: readonly Organisation[], to: Destination): Verdict {
  const named = to.organisation ?? null;
  const own = organisations.filter((o) => adminOf(standing, o.id));
  // As before for someone who creates nowhere: a project they cannot see is not there.
  if (own.length === 0) return { refused: to.project === null ? forbiddenRole : noProject };
  if (named === null) return { organisation: own[0]?.id ?? null };
  if (adminOf(standing, named)) return { organisation: named };
  return { refused: standing.seen.has(named) ? forbiddenRole : noOrganisation };
}

export function judgeDestination(standing: Standing, places: Places, to: Destination): Verdict {
  const found = places.projects.find((p) => p.id === to.project);
  if (!found) return newProject(standing, places, to);
  const refused = runsInstallation(standing) ? undefined : projectRefusal(standing, found.id, 'write');
  if (refused) return { refused };
  const elsewhere = to.organisation != null && to.organisation !== found.organisation;
  return elsewhere ? { refused: noProject } : { organisation: found.organisation };
}

/** The credential as the publication judges it again. */
export const publisherOf = ({ actor, token, machine }: Caller): Publisher => ({
  actor,
  ...(token && { token: token.id }),
  ...(machine !== undefined && { machine }),
});

const resolved = new WeakMap<FastifyRequest, string | null>();

/** The organisation `allowUpload` let this request upload for. */
export const organisationFor = (request: FastifyRequest): string | null => resolved.get(request) ?? null;

async function verdictOf(session: UploadSession, caller: Caller, to: Destination): Promise<Verdict> {
  const places = await session.places();
  if (!to.upload) return judgeDestination(caller.standing, places, to);
  const refused = startedRefusal(caller.standing, places, to);
  return refused ? { refused } : { organisation: to.organisation ?? null };
}

export async function allowUpload(
  session: UploadSession,
  request: FastifyRequest,
  reply: FastifyReply,
  destination: Destination,
) {
  const verdict = await verdictOf(session, session.callerOf(request), destination);
  if ('organisation' in verdict) {
    resolved.set(request, verdict.organisation);
    return undefined;
  }
  const { refused } = verdict;
  await session.refused(request, refused);
  if (destination.close && !request.raw.complete) reply.header('Connection', 'close');
  return reply.code(refused.status).send({ error: refused.error, message: refused.message });
}
