/* `POST /oauth/token`: exchanges a one-time code and its PKCE verifier for an ordinary access
   token, form-encoded in and JSON out. No client secret and no refresh token. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { checkOauthTokenRequest, type OauthTokenRequest } from '@beetle-design/contracts';
import { exchangeCode, type ExchangeDeps } from '../../../application/oauth-exchange.js';
import { secretHash } from '../../../application/token-auth.js';
import { clientIdPattern, verifierPattern } from '../../../domain/oauth.js';
import type { OAuthStore } from '../../../ports/oauth.js';
import type { RateLimiter } from '../../../ports/transient-state.js';
import { client as addressOf } from '../session/accounts.js';
import { newAccessToken } from '../session/secrets.js';
import { oauthError, withinLimit } from './answers.js';

export const exchangesPerMinute = 30;

export interface TokenEndpointDeps extends ExchangeDeps {
  oauth: OAuthStore;
  limiter: RateLimiter;
}

/** The form as one value per name; undefined when a name repeats. */
export function readForm(body: string): Record<string, string> | undefined {
  const form = new URLSearchParams(body);
  const names = [...form.keys()];
  return new Set(names).size === names.length ? Object.fromEntries(form) : undefined;
}

type Exchange = OauthTokenRequest & { code: string; client_id: string; redirect_uri: string; code_verifier: string };

const complete = (body: OauthTokenRequest): body is Exchange =>
  Boolean(body.code && body.client_id && body.redirect_uri) && verifierPattern.test(body.code_verifier ?? '');

async function exchange(deps: TokenEndpointDeps, request: FastifyRequest, reply: FastifyReply, body: Exchange) {
  const found = clientIdPattern.test(body.client_id) ? await deps.oauth.client(body.client_id) : undefined;
  if (!found) return oauthError(reply, 400, 'invalid_client', 'This client is not registered.');
  const secret = newAccessToken();
  const outcome = await exchangeCode(deps, {
    codeHash: secretHash(body.code),
    clientId: found.id,
    clientName: found.name,
    redirectUri: body.redirect_uri,
    verifier: body.code_verifier,
    resource: body.resource,
    address: addressOf(request),
    secret,
    secretHash: secretHash(secret),
  });
  if (!outcome.ok)
    return oauthError(reply, 400, outcome.error, 'The code is not valid for this request; sign in again.');
  return reply
    .header('Pragma', 'no-cache')
    .send({ access_token: secret, token_type: 'Bearer', expires_in: outcome.expiresIn });
}

export const tokenEndpoint = (deps: TokenEndpointDeps) => async (request: FastifyRequest, reply: FastifyReply) => {
  if (!(await withinLimit(deps.limiter, request, reply))) return reply;
  const invalid = (message: string) => oauthError(reply, 400, 'invalid_request', message);
  const type = request.headers['content-type'] ?? '';
  if (!type.startsWith('application/x-www-form-urlencoded') || typeof request.body !== 'string')
    return invalid('Send the parameters as application/x-www-form-urlencoded.');
  const form = readForm(request.body);
  const body = form && checkOauthTokenRequest(form);
  if (!body?.ok) return invalid('Send grant_type and each parameter once, within its length.');
  if (body.value.grant_type !== 'authorization_code')
    return oauthError(reply, 400, 'unsupported_grant_type', 'Only authorization_code is offered.');
  if (!complete(body.value)) return invalid('Send code, client_id, redirect_uri and code_verifier.');
  return exchange(deps, request, reply, body.value);
};
