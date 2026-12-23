/* `GET /oauth/authorize`: checks the request, holds it server-side and sends the browser to the
   consent page, which signs the person in if need be. Nothing is redirected to before the client
   and a redirect URI it registered are known. A later problem goes back to the client only on a
   loopback URI: anyone may register an `https` one, and this must not be an open redirect. */
import { randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { startRequest, type ClientDeps } from '../../../application/oauth-clients.js';
import {
  challengePattern,
  clientIdPattern,
  isLoopback,
  isRegistered,
  isState,
  redirectTo,
  type OAuthClient,
} from '../../../domain/oauth.js';
import type { RateLimiter } from '../../../ports/transient-state.js';
import { client as addressOf } from '../session/accounts.js';
import { oauthError, withinLimit } from './answers.js';

export const authorizationsPerMinute = 30;
export const consentPage = '/consent';

export interface AuthorizeDeps extends ClientDeps {
  /** The issuer: the MCP origin. */
  issuer: string;
  /** The web origin, where the consent page is. */
  web: string;
  /** The addresses of the one resource a token is for, `/mcp`; the first is the one published. */
  resources: readonly string[];
  limiter: RateLimiter;
}

interface Problem {
  error: string;
  description: string;
}

const problem = (error: string, description: string): Problem => ({ error, description });

/** The one value of a parameter; undefined when absent or repeated. */
const single = (query: URLSearchParams, name: string): string | undefined => {
  const [value, ...others] = query.getAll(name);
  return others.length === 0 ? value : undefined;
};

/** What is wrong with a request whose client and redirect URI hold. */
function problemIn(query: URLSearchParams, resources: readonly string[]): Problem | undefined {
  if ([...new Set(query.keys())].some((name) => query.getAll(name).length > 1))
    return problem('invalid_request', 'Send each parameter once.');
  if (!isState(query.get('state') ?? ''))
    return problem('invalid_request', 'state is printable ASCII of at most 1024 characters.');
  if (query.get('response_type') !== 'code')
    return problem('unsupported_response_type', 'Only the response type "code" is offered.');
  if (query.get('code_challenge_method') !== 'S256' || !challengePattern.test(query.get('code_challenge') ?? ''))
    return problem('invalid_request', 'PKCE with code_challenge_method S256 is required.');
  const resource = query.get('resource');
  if (resource !== null && !resources.includes(resource))
    return problem('invalid_target', `The only resource is ${resources[0]}.`);
  return undefined;
}

async function target(deps: AuthorizeDeps, query: URLSearchParams) {
  const id = single(query, 'client_id');
  const found: OAuthClient | undefined = id && clientIdPattern.test(id) ? await deps.oauth.client(id) : undefined;
  if (!found)
    return 'This app is not registered here, or was removed after a month unused. In the app, clear its sign-in and connect again.';
  const uri = single(query, 'redirect_uri');
  if (!uri || !isRegistered(found.redirectUris, uri)) return 'The address to return to is not one this app registered.';
  return { client: found, redirectUri: uri };
}

export const authorization = (deps: AuthorizeDeps) => async (request: FastifyRequest, reply: FastifyReply) => {
  if (!(await withinLimit(deps.limiter, request, reply))) return reply;
  const at = request.url.indexOf('?');
  const query = new URLSearchParams(at >= 0 ? request.url.slice(at) : '');
  const found = await target(deps, query);
  if (typeof found === 'string') return oauthError(reply, 400, 'invalid_request', found);
  reply.header('Referrer-Policy', 'no-referrer');
  const wrong = problemIn(query, deps.resources);
  if (wrong) {
    if (!isLoopback(found.redirectUri)) return oauthError(reply, 400, wrong.error, wrong.description);
    const sent = single(query, 'state');
    const state = sent !== undefined && isState(sent) ? sent : undefined;
    const params = { error: wrong.error, error_description: wrong.description, state };
    return reply.redirect(redirectTo(found.redirectUri, deps.issuer, params), 303);
  }
  const id = randomBytes(32).toString('base64url');
  const held = await startRequest(deps, {
    id,
    clientId: found.client.id,
    redirectUri: found.redirectUri,
    state: query.get('state'),
    codeChallenge: query.get('code_challenge') as string,
    resource: query.get('resource') ?? (deps.resources[0] as string),
    address: addressOf(request),
  });
  if (!held) return oauthError(reply, 400, 'invalid_request', 'This app is no longer registered.');
  const page = new URL(consentPage, deps.web);
  page.searchParams.set('request', id);
  return reply.redirect(page.href, 303);
};
