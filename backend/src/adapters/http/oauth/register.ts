/* `POST /oauth/register` (RFC 7591): public clients only, with `https` or loopback `http`
   redirect URIs. No session and no CSRF: it grants nothing. */
import { randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { checkOauthRegisterRequest, type OauthRegisterRequest } from '@beetle-design/contracts';
import { registerClient, type ClientDeps } from '../../../application/oauth-clients.js';
import { clientName, isRedirectUri, type OAuthClient } from '../../../domain/oauth.js';
import type { RateLimiter } from '../../../ports/transient-state.js';
import { client as addressOf } from '../session/accounts.js';
import { oauthError, withinLimit } from './answers.js';

export const registrationsPerHour = 20;

/** Why this metadata is not a public authorization-code client. */
function metadataProblem(body: OauthRegisterRequest): string | undefined {
  if ((body.token_endpoint_auth_method ?? 'none') !== 'none')
    return 'Only public clients are registered: token_endpoint_auth_method must be "none".';
  if (body.grant_types && !body.grant_types.includes('authorization_code'))
    return 'Only the authorization_code grant is offered.';
  if (body.response_types && !body.response_types.includes('code')) return 'Only the response type "code" is offered.';
  return undefined;
}

const registered = (made: OAuthClient) => ({
  client_id: made.id,
  client_id_issued_at: Math.floor(Date.parse(made.createdAt) / 1000),
  client_name: made.name,
  redirect_uris: made.redirectUris,
  token_endpoint_auth_method: 'none',
  grant_types: ['authorization_code'],
  response_types: ['code'],
});

export const registration =
  (deps: ClientDeps, limiter: RateLimiter) => async (request: FastifyRequest, reply: FastifyReply) => {
    if (!(await withinLimit(limiter, request, reply))) return reply;
    const invalid = (message: string, error = 'invalid_client_metadata') => oauthError(reply, 400, error, message);
    const body = checkOauthRegisterRequest(request.body);
    if (!body.ok) return invalid('Send client metadata with 1 to 5 redirect_uris.');
    const problem = metadataProblem(body.value);
    if (problem) return invalid(problem);
    const uris = [...new Set(body.value.redirect_uris)];
    if (!uris.every(isRedirectUri))
      return invalid(
        'Each redirect URI is https, or http on 127.0.0.1, [::1] or localhost, without a fragment.',
        'invalid_redirect_uri',
      );
    const name = clientName(body.value.client_name ?? 'An app');
    if (!name) return invalid('Name the client in 1 to 80 visible characters, not a secret.');
    const made = await registerClient(deps, {
      id: `mcp_${randomBytes(16).toString('base64url')}`,
      name,
      redirectUris: uris,
      address: addressOf(request),
    });
    if (!made) return oauthError(reply, 503, 'temporarily_unavailable', 'No more clients can be registered just now.');
    return reply.code(201).send(registered(made));
  };
