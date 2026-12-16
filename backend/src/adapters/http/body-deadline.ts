/* The whole-request limit per route. Node's own requestTimeout is one value for the server, and
   the import route needs 30 minutes, so Node gets that and every other route keeps its 5 minutes
   here: a request whose body has not fully arrived by then is answered 408 and its socket closed. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { clientErrorHandler } from './http-errors.js';

const timeout = () => Object.assign(new Error('request timeout'), { code: 'ERR_HTTP_REQUEST_TIMEOUT' });

export function bodyDeadline(ms: number, exempt: (request: FastifyRequest) => boolean) {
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
