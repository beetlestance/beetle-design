/* GET /api/v1/cli: the beetle-design command, one file for Node. Public, so a person can fetch it
   before signing in: it is this repository's code and holds only the installation's address. */
import type { FastifyInstance } from 'fastify';

export function cliRoutes(app: FastifyInstance, cli: string): void {
  app.get('/api/v1/cli', async (_request, reply) =>
    reply
      .type('text/javascript; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="beetle-design"')
      .header('X-Content-Type-Options', 'nosniff')
      .send(cli),
  );
}
