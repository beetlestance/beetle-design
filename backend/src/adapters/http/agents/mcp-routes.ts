/* The MCP server at /mcp (Streamable HTTP, stateless): one JSON-RPC message per POST, with a
   personal access token or a service account. A browser session is never read here. There is no
   stream to open or session to end, so GET and DELETE answer 405. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { refusalFor } from '../http-errors.js';
import { isBearer } from '../session/bearer.js';
import type { Caller } from '../session/index.js';
import { handleMcp } from './mcp-server.js';

export const mcpPath = '/mcp';
const resourceMetadata = `/.well-known/oauth-protected-resource${mcpPath}`;
const bodyBytes = 1024 * 1024;

export interface McpDeps {
  version: string;
  /** The web origin and the address programs use: the only `Origin`s accepted. */
  origin: string;
  mcpOrigin: string;
  session: {
    guard: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
    callerOf: (request: FastifyRequest) => Caller;
  };
}

const error = (code: string, message: string) => ({ error: code, message });
const rpcError = (reply: FastifyReply, code: number, message: string) =>
  reply.code(400).send({ jsonrpc: '2.0', id: null, error: { code, message } });

/** A page of another origin must not reach this endpoint, DNS rebinding included. */
const checkOrigin = (accepted: readonly string[]) => async (request: FastifyRequest, reply: FastifyReply) => {
  const sent = request.headers.origin;
  if (sent !== undefined && !accepted.includes(sent))
    return reply.code(403).send(error('origin_not_allowed', 'Requests from other sites are refused.'));
  return undefined;
};

const tokenOnly = (guard: McpDeps['session']['guard']) => async (request: FastifyRequest, reply: FastifyReply) => {
  if (!isBearer(request.headers.authorization))
    return reply.code(401).send(error('token_required', 'Send a token as "Authorization: Bearer <token>".'));
  return guard(request, reply);
};

const notAllowed = async (_request: FastifyRequest, reply: FastifyReply) =>
  reply.code(405).header('Allow', 'POST').send(error('method_not_allowed', 'Send each message with POST.'));

/** A body Fastify's parser refused is a JSON-RPC parse error; other failures keep their answer. */
function failure(thrown: unknown, request: FastifyRequest, reply: FastifyReply) {
  const { status, error: code, message } = refusalFor(thrown);
  if (code === 'invalid_request') return rpcError(reply, -32700, message);
  if (status >= 500) console.error(`${request.method} ${mcpPath} failed:`, thrown);
  return reply.code(status).send(error(code, message));
}

export function mcpRoutes(app: FastifyInstance, { version, origin, mcpOrigin, session }: McpDeps): void {
  app.register(async (scope) => {
    scope.addHook('onRequest', checkOrigin([origin, mcpOrigin]));
    scope.addHook('onSend', async (_request, reply, payload) => {
      // Where a client finds how to sign in (RFC 9728).
      if (reply.statusCode === 401)
        reply.header('WWW-Authenticate', `Bearer resource_metadata="${mcpOrigin}${resourceMetadata}"`);
      return payload;
    });
    scope.setErrorHandler(async (thrown, request, reply) => failure(thrown, request, reply));
    // Answered before any body is read, so a DELETE with an empty JSON body is a 405 too.
    scope.get(mcpPath, { onRequest: notAllowed }, notAllowed);
    scope.delete(mcpPath, { onRequest: notAllowed }, notAllowed);
    scope.post(mcpPath, { bodyLimit: bodyBytes, onRequest: tokenOnly(session.guard) }, async (request, reply) => {
      const { body } = request;
      if (Array.isArray(body)) return rpcError(reply, -32600, 'Send one message per request, not a batch.');
      if (typeof body !== 'object' || body === null) return rpcError(reply, -32600, 'Send one JSON-RPC message.');
      const answered = await handleMcp({ app, request, caller: session.callerOf(request), version });
      reply.code(answered.status);
      const type = answered.headers.get('content-type');
      if (type) reply.type(type);
      return reply.send(await answered.text());
    });
  });
}
