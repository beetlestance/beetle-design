/* Fixed error bodies for refusals that Fastify or Node raise before a route runs. */
import type { Socket } from 'node:net';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { TransientStateUnavailable } from '../../ports/transient-state.js';

export interface Refusal {
  status: number;
  error: string;
  message: string;
}

const refusal = (status: number, error: string, message: string): Refusal => ({ status, error, message });

/**
 * Fastify's own error codes mapped to stable public codes and fixed sentences. Fastify's
 * messages are never sent: some echo the request path or parser text.
 */
const fastifyRefusals: Record<string, Refusal> = {
  FST_ERR_CTP_BODY_TOO_LARGE: refusal(413, 'body_too_large', 'The request body is larger than this operation accepts.'),
  FST_ERR_CTP_INVALID_MEDIA_TYPE: refusal(
    415,
    'unsupported_media_type',
    'This operation does not accept that content type.',
  ),
  FST_ERR_CTP_INVALID_CONTENT_LENGTH: refusal(
    400,
    'invalid_request',
    'The body length does not match the Content-Length header.',
  ),
  FST_ERR_CTP_EMPTY_JSON_BODY: refusal(400, 'invalid_request', 'The JSON body is empty.'),
  FST_ERR_CTP_INVALID_JSON_BODY: refusal(400, 'invalid_request', 'The body is not valid JSON.'),
  FST_ERR_BAD_URL: refusal(400, 'invalid_request', 'The request path is not valid.'),
  FST_ERR_MAX_PARAM_LENGTH: refusal(414, 'invalid_request', 'A path segment is too long.'),
};

const otherClientError = refusal(400, 'invalid_request', 'The request was refused.');
export const internalError = refusal(500, 'internal_error', 'The request failed inside the backend; see its log.');
/** Configured Redis does not answer: sign-in and session starts wait for it; signed-in browsers do not. */
export const stateUnavailable = refusal(
  503,
  'state_unavailable',
  'Sign-in is unavailable because the installation’s Redis is not answering. Try again in a minute.',
);

interface Failure {
  code?: unknown;
  statusCode?: unknown;
}

/** A refusal Fastify or its JSON parser raised, by its code. */
function fastifyRefusal(failure: unknown, { code, statusCode }: Failure): Refusal | undefined {
  const known = typeof code === 'string' ? fastifyRefusals[code] : undefined;
  if (known) return known;
  // The JSON parser throws a SyntaxError with status 400 (bad syntax or a forbidden __proto__ key).
  return failure instanceof SyntaxError && statusCode === 400
    ? fastifyRefusals.FST_ERR_CTP_INVALID_JSON_BODY
    : undefined;
}

/** The public refusal for a thrown value; 4xx stays a client error, anything else is a 500. */
export function refusalFor(failure: unknown): Refusal {
  const fields = (typeof failure === 'object' && failure !== null ? failure : {}) as Failure;
  if (failure instanceof TransientStateUnavailable) return stateUnavailable;
  const known = fastifyRefusal(failure, fields);
  if (known) return known;
  const { statusCode } = fields;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return { ...otherClientError, status: statusCode };
  }
  return internalError;
}

/** A browser opening an OIDC route as a page (GET or HEAD asking for HTML), not an API client. */
function isSignInNavigation(request: FastifyRequest): boolean {
  const accept = request.headers.accept ?? '';
  return (
    (request.method === 'GET' || request.method === 'HEAD') &&
    request.routeOptions.url?.startsWith('/api/v1/auth/oidc/') === true &&
    accept.includes('text/html')
  );
}

/** The web page a browser lands on when transient state does not answer; it needs neither a session
    nor transient state. It keeps only the sign-in's own `return_to` (a site path) for Try again. */
function unavailablePage(request: FastifyRequest): string {
  const page = new URLSearchParams({ code: stateUnavailable.error });
  const query = request.url.indexOf('?');
  const back = new URLSearchParams(query >= 0 ? request.url.slice(query) : '').get('return_to');
  if (back && back.startsWith('/') && !back.startsWith('//') && back.length <= 2048) page.set('return_to', back);
  return `/sign-in/unavailable?${page}`;
}

/** Sends a refusal; a 500 is logged with the method and route only, never answered with detail. */
export function sendRefusal(failure: unknown, request: FastifyRequest, reply: FastifyReply) {
  const answer = refusalFor(failure);
  const route = `${request.method} ${request.routeOptions.url ?? '(no route)'}`;
  // Only the reason code: a client error's message might quote the connection.
  if (failure instanceof TransientStateUnavailable) {
    console.error(`${route} failed: Redis is not answering (${failure.reason})`);
    reply.header('Retry-After', '30');
    // A browser gets the web page in the sign-in chrome; API clients keep the JSON 503.
    if (isSignInNavigation(request))
      return reply.header('Cache-Control', 'no-store').redirect(unavailablePage(request), 303);
  } else if (answer.status >= 500) console.error(`${route} failed:`, failure);
  return reply
    .code(answer.status)
    .header('Cache-Control', 'no-store')
    .send({ error: answer.error, message: answer.message });
}

const socketRefusals: Record<string, Refusal> = {
  ERR_HTTP_REQUEST_TIMEOUT: refusal(408, 'request_timeout', 'The request took too long to arrive.'),
  HPE_HEADER_OVERFLOW: refusal(431, 'headers_too_large', 'The request headers are larger than 16 KiB.'),
};

/** Replaces Fastify's default client-error writer, so even parse failures answer `{ error, message }`. */
export function clientErrorHandler(failure: Error & { code?: string }, socket: Socket): void {
  if (failure.code === 'ECONNRESET' || socket.destroyed) return;
  const answer =
    socketRefusals[failure.code ?? ''] ?? refusal(400, 'invalid_request', 'The request is not valid HTTP.');
  const body = JSON.stringify({ error: answer.error, message: answer.message });
  if (socket.writable) {
    socket.write(
      `HTTP/1.1 ${answer.status} Refused\r\nConnection: close\r\nCache-Control: no-store\r\n` +
        `Content-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`,
    );
  }
  socket.destroy();
}
