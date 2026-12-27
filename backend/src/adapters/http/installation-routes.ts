/* The Installation page's facts (decision 022): how people reach the installation, the sign-in
   provider and its owner. Behind the session guard, for the Owner and Admins. Never the client
   secret. */
import type { FastifyInstance } from 'fastify';
import type { Clearing } from '../../application/clear-screenshots.js';
import { keptVersions } from '../../domain/screenshots.js';
import { sessionHours } from './session/index.js';

export interface InstallationFacts {
  access: 'local' | 'network';
  origin: URL;
  /** The OpenID Connect issuer and client of a network installation. */
  provider?: { name: string; issuer: URL; clientId: string } | undefined;
  owner: () => Promise<{ name: string | null; email: string | null } | undefined>;
  screenshots: Pick<Clearing, 'keeping' | 'usage'>;
}

export function installationRoutes(app: FastifyInstance, facts: InstallationFacts): void {
  app.get('/api/v1/installation', async (_request, reply) => {
    const network = facts.access === 'network' && facts.provider;
    const owner = network ? await facts.owner() : undefined;
    return reply.send({
      access: facts.access,
      origin: facts.origin.origin,
      provider: network ? { name: network.name, issuer: network.issuer.href, clientId: network.clientId } : null,
      owner: network ? { name: owner?.name ?? null, email: owner?.email ?? null } : null,
      sessionHours,
      screenshots: {
        keep: await facts.screenshots.keeping(),
        kept: keptVersions,
        bytes: await facts.screenshots.usage(),
      },
    });
  });
}
