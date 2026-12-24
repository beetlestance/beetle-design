/* GET /api/v1/agent-skill: the skill as a .zip holding beetle-design/SKILL.md, for a session or a
   token with read (the caller registers it inside the browser scope). */
import type { FastifyInstance } from 'fastify';
import { agentSkill } from './skill.js';
import { zipOf } from '../zip.js';

export function agentSkillRoutes(app: FastifyInstance, origin: string, mcpOrigin: string): void {
  const archive = zipOf([{ path: 'beetle-design/SKILL.md', text: agentSkill(origin, mcpOrigin) }]);
  app.get('/api/v1/agent-skill', async (_request, reply) =>
    reply
      .type('application/zip')
      .header('Content-Disposition', 'attachment; filename="beetle-design-skill.zip"')
      .header('X-Content-Type-Options', 'nosniff')
      .send(archive),
  );
}
