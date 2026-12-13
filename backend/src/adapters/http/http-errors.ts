/* Fixed error bodies for refusals that Fastify or Node raise before a route runs. */
import type { Socket } from 'node:net';
import type { FastifyReply, FastifyRequest } from 'fastify';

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

interface Failure {
  code?: unknown;
  statusCode?: unknown;
}

/** The public refusal for a thrown value; 4xx stays a client error, anything else is a 500. */
export function refusalFor(failure: unknown): Refusal {
  const { code, statusCode } = (typeof failure === 'object' && failure !== null ? failure : {}) as Failure;
  const known = typeof code === 'string' ? fastifyRefusals[code] : undefined;
  if (known) return known;
  // The JSON parser throws a SyntaxError with status 400 (bad syntax or a forbidden __proto__ key).
  if (failure instanceof SyntaxError && statusCode === 400) return fastifyRefusals.FST_ERR_CTP_INVALID_JSON_BODY!;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return { ...otherClientError, status: statusCode };
  }
  return internalError;
}

/** Sends a refusal; a 500 is logged with the method and route only, never answered with detail. */
export function sendRefusal(failure: unknown, request: FastifyRequest, reply: FastifyReply) {
  const answer = refusalFor(failure);
  if (answer.status >= 500)
    console.error(`${request.method} ${request.routeOptions.url ?? '(no route)'} failed:`, failure);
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
