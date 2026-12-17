/* The Installation page's facts (decision 022): how people reach the installation, the sign-in
   provider and its owner, and the push token. Behind the session guard, for the owner only. Never
   the client secret, a token or a hash. */
import type { FastifyInstance } from 'fastify';
import type { ManagedPushTokens } from '../../ports/push-tokens.js';
import type { OwnerProfile } from '../sqlite/oidc-owner.js';
import { sessionHours } from './session/index.js';

export interface InstallationFacts {
  access: 'local' | 'network';
  origin: URL;
  /** The OpenID Connect issuer and client of a network installation. */
  provider?: { issuer: URL; clientId: string } | undefined;
  owner: () => Promise<OwnerProfile | undefined>;
  tokens: Pick<ManagedPushTokens, 'version' | 'createdAt'>;
}

export function installationRoutes(app: FastifyInstance, facts: InstallationFacts): void {
  app.get('/api/v1/installation', async (_request, reply) => {
    const network = facts.access === 'network' && facts.provider;
    const owner = network ? await facts.owner() : undefined;
    return reply.send({
      access: facts.access,
      origin: facts.origin.origin,
      provider: network ? { host: network.issuer.host, issuer: network.issuer.href, clientId: network.clientId } : null,
      owner: network ? { name: owner?.name ?? null, email: owner?.email ?? null } : null,
      pushToken: {
        configured: (await facts.tokens.version()) !== 'none',
        createdAt: (await facts.tokens.createdAt()) ?? null,
      },
      sessionHours,
    });
  });
}
