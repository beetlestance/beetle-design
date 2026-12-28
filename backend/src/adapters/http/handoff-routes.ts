/* Handing off a named version of a design (D6): handoff.json, one of its files, or the .zip. The
   credentials of the design's other reads: any role on the project, or a token with read. */
import { isBase64 } from '@beetle-design/contracts/folders';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { readHandoff, readHandoffFiles, type HandoffDeps, type HandoffRequest } from '../../application/handoff.js';
import { answer, bad, design, designScope, projectOf, type DesignSession } from './design-http.js';
import { zipOf } from './zip.js';

/** A named version, by name or id. */
export const namedVersionPattern = /^(v[1-9][0-9]{0,5}|[0-9a-f]{32})$/;

interface Versioned {
  Params: { project: string; version: string };
}

type Query = Record<string, string | undefined>;

function requested(request: FastifyRequest<Versioned>): HandoffRequest | string {
  const { version } = request.params;
  const { screens = 'approved' } = request.query as Query;
  if (!namedVersionPattern.test(version)) return 'Need a named version: its name, such as v3, or its id.';
  if (screens !== 'approved' && screens !== 'all') return 'screens is approved (the default) or all.';
  return { project: projectOf(request), version, all: screens === 'all' };
}

/** `mossy-v3-handoff.zip`; a project id may hold a colon, which file names on some systems may not. */
const fileName = (project: string, version: string) =>
  `${project.replace(/[^A-Za-z0-9._-]/g, '-')}-${version}-handoff.zip`;

export function handoffRoutes(app: FastifyInstance, deps: HandoffDeps, session: DesignSession): void {
  const handoff = `${design}/versions/:version/handoff`;
  const route = (
    scope: FastifyInstance,
    url: string,
    handle: (asked: HandoffRequest, request: FastifyRequest, reply: FastifyReply) => Promise<unknown>,
  ) =>
    scope.get<Versioned>(url, async (request, reply) => {
      const asked = requested(request);
      return typeof asked === 'string' ? bad(reply, asked) : handle(asked, request, reply);
    });

  designScope(app, session, (scope) => {
    route(scope, handoff, async (asked, _request, reply) => {
      const read = await readHandoff(deps, asked);
      return answer(reply, read.ok ? { ok: true, value: read.value.data } : read);
    });

    route(scope, `${handoff}/files`, async (asked, request, reply) => {
      const { path } = request.query as Query;
      if (!path || path.length > 120) return bad(reply, 'Need path, one of the files handoff.json lists.');
      const read = await readHandoffFiles(deps, asked);
      if (!read.ok) return answer(reply, read);
      const file = read.value.files.find((f) => f.path === path);
      if (file) return reply.send(file);
      return reply.code(404).send({ error: 'file_not_found', message: 'This handoff has no such file.' });
    });

    route(scope, `${handoff}.zip`, async (asked, _request, reply) => {
      const read = await readHandoffFiles(deps, asked);
      if (!read.ok) return answer(reply, read);
      const { data, files } = read.value;
      return reply
        .type('application/zip')
        .header('Content-Disposition', `attachment; filename="${fileName(data.project.id, data.version.name)}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .send(zipOf(files.map((f) => (isBase64(f.path) ? { ...f, base64: true } : f))));
    });
  });
}
