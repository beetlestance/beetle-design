/* The Installation page's sessions: the live sessions of this session's account, and signing out
   one of them or all of them. Behind the session guard, so a sign-out needs CSRF and the exact
   Origin. Sessions are named by their opaque id; never a token or a hash. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { SessionStore } from '../../../ports/sessions.js';
import { clearCookie, sessionHours } from './cookies.js';
import type { Guarded } from './accounts.js';

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;

export interface SessionListOptions {
  guard: Guard;
  sessionOf: (request: FastifyRequest) => Guarded;
  sameAccount: (session: Guarded) => (string | null)[];
  store: SessionStore;
  now: () => Date;
  secure: boolean;
}

/** The most sessions one answer lists; `total` counts them all. */
const listed = 200;
const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const error = (code: string, message: string) => ({ error: code, message });

export function sessionListRoutes(app: FastifyInstance, options: SessionListOptions) {
  const { guard, sessionOf, store } = options;
  const at = () => options.now().toISOString();
  /** Only the owner manages sessions; the guard already refused anyone else. */
  const owner = { onRequest: guard };

  app.get('/api/v1/sessions', owner, async (request, reply) => {
    const session = sessionOf(request);
    const { total, sessions } = await store.list(options.sameAccount(session), at(), listed);
    return reply.send({
      sessionHours,
      total,
      sessions: sessions.map((s) => ({
        id: s.id,
        current: s.id === session.id,
        browser: s.browser ?? 'A browser',
        address: s.address,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      })),
    });
  });

  app.delete<{ Params: { id: string } }>('/api/v1/sessions/:id', owner, async (request, reply) => {
    const session = sessionOf(request);
    const { id } = request.params;
    if (!idPattern.test(id)) return reply.code(400).send(error('invalid_request', 'Name a session by its id.'));
    if (!(await store.has(id, options.sameAccount(session), at())))
      return reply.code(404).send(error('session_not_found', 'No such session; it may have ended already.'));
    await store.revoke(id);
    if (id === session.id) reply.header('Set-Cookie', clearCookie(options.secure));
    return reply.code(204).send();
  });

  app.delete('/api/v1/sessions', owner, async (request, reply) => {
    await store.revokeAll(options.sameAccount(sessionOf(request)));
    reply.header('Set-Cookie', clearCookie(options.secure));
    return reply.code(204).send();
  });
}
