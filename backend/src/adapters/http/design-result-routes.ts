import { PassThrough } from 'node:stream';
import { renderAnalysis } from '../../application/render-analysis.js';
import { renderChecks, type CheckListDeps } from '../../application/render-checks.js';
import { RendererBusy } from '../../application/render-places.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { checkDesignAnalysisRequest, checkDesignResultsFindRequest } from '@beetle-design/contracts';
import { findDesignResults } from '../../application/design-results.js';
import { placeOf, answer, design, designScope, invalid, projectOf, type DesignSession } from './design-http.js';

/** Thousands of names, or a batch of full results. */
const bodyLimit = 4 * 1024 * 1024;

/** A renderer at work is told apart from one that cannot be reached or refused: the first is asked again. */
function notAnswered(reply: FastifyReply, unavailable: string, error: unknown) {
  if (!(error instanceof RendererBusy))
    return reply.code(503).send({ error: unavailable, message: 'Renderer unavailable.' });
  return reply
    .code(503)
    .header('Retry-After', '2')
    .send({ error: 'renderer_busy', message: 'The renderer is busy. Try again shortly.' });
}

/** A Break UI run's lines as they come, with an empty one while it waits or works without news, so that
    the connection is kept. */
function breakStream(
  reply: FastifyReply,
  run: (progress: (line: string) => void) => ReturnType<typeof renderAnalysis>,
) {
  const stream = new PassThrough();
  const progress = (line: string) => {
    if (!stream.writableNeedDrain) stream.write(line);
  };
  const quiet = setInterval(() => progress('\n'), 20_000);
  void run(progress)
    .then(
      (answer) => stream.end(answer.ok ? JSON.stringify(answer.value) + '\n' : ''),
      () => stream.end(),
    )
    .finally(() => clearInterval(quiet));
  return reply.header('X-Accel-Buffering', 'no').type('application/x-ndjson').send(stream);
}

export function designResultRoutes(app: FastifyInstance, deps: CheckListDeps, session: DesignSession): void {
  designScope(app, session, (scope) => {
    scope.post(`${design}/results/find`, { bodyLimit }, async (request, reply) => {
      const body = checkDesignResultsFindRequest(request.body);
      if (!body.ok) return invalid(reply, body.errors);
      return answer(reply, await findDesignResults(deps, projectOf(request), body.value.names));
    });
    // What Checks lists, from what is kept: nothing is drawn, so a token may ask.
    scope.get<{ Params: { version: string } }>(`${design}/versions/:version/checks`, async (request, reply) => {
      const stop = new AbortController();
      reply.raw.once('close', () => stop.abort());
      const target = { ...placeOf(request), version: request.params.version };
      try {
        return answer(reply, await renderChecks(deps, target, stop.signal));
      } catch (error) {
        return notAnswered(reply, 'checks_unavailable', error);
      }
    });
    scope.post<{ Params: { version: string } }>(
      `${design}/versions/:version/analysis`,
      { bodyLimit },
      async (request, reply) => {
        const body = checkDesignAnalysisRequest(request.body);
        if (!body.ok) return invalid(reply, body.errors);
        const stop = new AbortController();
        reply.raw.once('close', () => stop.abort());
        const target = { ...placeOf(request), version: request.params.version };
        const run = (progress?: (line: string) => void) =>
          renderAnalysis(deps, target, body.value, stop.signal, progress);
        if (body.value.kind === 'break') return breakStream(reply, run);
        try {
          return answer(reply, await run());
        } catch (error) {
          return notAnswered(reply, 'analysis_unavailable', error);
        }
      },
    );
  });
}
