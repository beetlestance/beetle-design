/* The whole-request limit per route. Node's own requestTimeout is one value for the server, and
   the import route needs 30 minutes, so Node gets that and every other route keeps its 5 minutes
   here: a request whose body has not fully arrived by then is answered 408 and its socket closed. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { clientErrorHandler } from './http-errors.js';
import { ANSWERED_WITHIN_MS } from '../../application/render-places.js';

const timeout = () => Object.assign(new Error('request timeout'), { code: 'ERR_HTTP_REQUEST_TIMEOUT' });

/** Lets the socket stay quiet for `ms` while an arrived request is worked on: a save of hundreds of files
    into a bucket takes longer than an idle connection is kept, and must not be cut off and then stored; a
    request the renderer answers waits its turn and then for the answer. */
function whileWorked(request: FastifyRequest, ms: number) {
  const { socket } = request.raw;
  // Injected requests have no socket timer; an import already allows itself longer.
  if (socket?.setTimeout && (socket.timeout ?? 0) < ms) socket.setTimeout(ms);
}

function bodyDeadline(ms: number, exempt: (request: FastifyRequest) => boolean) {
  const timers = new WeakMap<FastifyRequest, NodeJS.Timeout>();
  return {
    start(request: FastifyRequest, reply: FastifyReply) {
      if (request.raw.complete || exempt(request)) return;
      const timer = setTimeout(() => {
        if (request.raw.complete || reply.raw.headersSent) return;
        clientErrorHandler(timeout(), request.raw.socket);
      }, ms);
      timer.unref();
      timers.set(request, timer);
    },
    stop(request: FastifyRequest) {
      clearTimeout(timers.get(request));
      timers.delete(request);
    },
  };
}

/** The requests the renderer answers: the list of Checks and design analysis. */
const rendered = /\/(checks|analysis)$/;

/** Every route's limit: `ms` for its body to arrive and, for a change, `ms` to be worked on. What the
    renderer answers may take longer. Routes under `exempt` set their own. */
export function limitTimes(app: FastifyInstance, ms: number, exempt: string) {
  const deadline = bodyDeadline(ms, (request) => (request.routeOptions.url ?? '').startsWith(exempt));
  app.addHook('onRequest', async (request, reply) => deadline.start(request, reply));
  app.addHook('onResponse', async (request) => deadline.stop(request));
  app.addHook('preHandler', async (request) => {
    if (rendered.test(request.routeOptions.url ?? '')) whileWorked(request, Math.max(ms, ANSWERED_WITHIN_MS));
    else if (request.method !== 'GET') whileWorked(request, ms);
  });
}
