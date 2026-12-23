/* Where a session may upload or import (route-access.ts, `route` scope): into a project it
   is Admin of, and likewise a token, within its person's role. Creating a project, or an upload
   that names none (its manifest decides), needs the Owner or an Admin. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { runsInstallation } from '../../domain/access.js';
import { forbiddenRole, noProject, projectRefusal, type AccessRefusal } from './route-access.js';
import type { Caller } from './session/index.js';

export interface UploadSession {
  guard: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  callerOf: (request: FastifyRequest) => Caller;
  /** Records a token's use that the route refused. */
  refused: (request: FastifyRequest, refusal: AccessRefusal) => Promise<void>;
  projects: () => Promise<{ id: string }[]>;
}

interface Destination {
  project: string | null;
  /** The request is about an upload already started, named by id. */
  upload?: boolean;
  close?: boolean;
}

const noUpload: AccessRefusal = { status: 404, error: 'upload_not_found', message: 'No such upload; start a new one.' };

function refusalFor(caller: Caller, { project, upload }: Destination): AccessRefusal | undefined {
  if (runsInstallation(caller.standing)) return undefined;
  if (project === null) return upload ? noUpload : forbiddenRole;
  const refused = projectRefusal(caller.standing, project, 'write');
  return refused === noProject && upload ? noUpload : refused;
}

export async function allowUpload(
  session: UploadSession,
  request: FastifyRequest,
  reply: FastifyReply,
  destination: Destination,
) {
  const refused = refusalFor(session.callerOf(request), destination);
  if (!refused) return undefined;
  await session.refused(request, refused);
  if (destination.close && !request.raw.complete) reply.header('Connection', 'close');
  return reply.code(refused.status).send({ error: refused.error, message: refused.message });
}
