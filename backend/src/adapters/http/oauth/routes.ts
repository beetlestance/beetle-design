/* MCP sign-in's public endpoints: the discovery documents (RFC 9728, RFC 8414), registration,
   authorization and the code exchange. Every address in them comes from the configured origin,
   never from a request. No session, cookie or CSRF is read here, and no CORS header is sent: an
   MCP client is not a web page. */
import type { FastifyInstance } from 'fastify';
import type { AccessStore } from '../../../ports/access.js';
import type { OAuthStore } from '../../../ports/oauth.js';
import type { TransientState } from '../../../ports/transient-state.js';
import { mcpPath } from '../agents/mcp-routes.js';
import { oauthFailure } from './answers.js';
import { authorization, authorizationsPerMinute } from './authorize.js';
import { registration, registrationsPerHour } from './register.js';
import { exchangesPerMinute, tokenEndpoint } from './token.js';

export interface OAuthRouteDeps {
  origin: URL;
  oauth: OAuthStore;
  access: AccessStore;
  transient: TransientState;
  now: () => Date;
  newId: () => string;
}

export const resourceMetadataPath = '/.well-known/oauth-protected-resource';

const serverMetadata = (issuer: string) => ({
  issuer,
  authorization_endpoint: `${issuer}/oauth/authorize`,
  token_endpoint: `${issuer}/oauth/token`,
  registration_endpoint: `${issuer}/oauth/register`,
  response_types_supported: ['code'],
  response_modes_supported: ['query'],
  grant_types_supported: ['authorization_code'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'],
  authorization_response_iss_parameter_supported: true,
});

function discovery(app: FastifyInstance, issuer: string): void {
  const resource = {
    resource: `${issuer}${mcpPath}`,
    authorization_servers: [issuer],
    bearer_methods_supported: ['header'],
    resource_name: 'Beetle Design',
  };
  app.get(resourceMetadataPath, async () => resource);
  app.get(`${resourceMetadataPath}${mcpPath}`, async () => resource);
  app.get('/.well-known/oauth-authorization-server', async () => serverMetadata(issuer));
}

export function oauthRoutes(app: FastifyInstance, deps: OAuthRouteDeps): void {
  const { oauth, access, transient, now, newId } = deps;
  const issuer = deps.origin.origin;
  const limiter = (name: string, limit: number, windowMs: number) => transient.limiter(name, limit, windowMs);
  app.register(async (scope) => {
    scope.setErrorHandler(async (thrown, request, reply) => oauthFailure(thrown, request, reply));
    scope.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_request, body, done) =>
      done(null, body),
    );
    discovery(scope, issuer);
    const clients = { oauth, now, newId };
    scope.post(
      '/oauth/register',
      { bodyLimit: 16 * 1024 },
      registration(clients, limiter('oauth-register', registrationsPerHour, 3_600_000)),
    );
    scope.get(
      '/oauth/authorize',
      { exposeHeadRoute: false },
      authorization({
        ...clients,
        issuer,
        resource: `${issuer}${mcpPath}`,
        limiter: limiter('oauth-authorize', authorizationsPerMinute, 60_000),
      }),
    );
    scope.post(
      '/oauth/token',
      { bodyLimit: 8 * 1024 },
      tokenEndpoint({ oauth, access, now, newId, limiter: limiter('oauth-token', exchangesPerMinute, 60_000) }),
    );
  });
}
