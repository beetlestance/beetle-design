/* The stream an open page listens on (docs/system/services.md#live-updates): that something of the
   project changed, never what. The session and its role are asked again before anything is sent, so
   one that has ended, or lost the project, hears nothing more. */
import { liveBeatMs, type LiveMessage } from '@beetle-design/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { LiveFeed } from '../../application/live-feed.js';
import type { DesignStore } from '../../ports/design-store.js';
import { projectPathPattern } from './params.js';

/** Streams each hold a connection of the server's `maxConnections`; these leave room for requests. */
export const streamLimits = { perSession: 4, total: 32 };
/** A reader this far behind is not reading. */
const BEHIND = 16 * 1024;

export interface LiveDeps {
  feed: LiveFeed;
  designs: Pick<DesignStore, 'design'>;
}

export interface LiveSessions {
  /** The session of a request the guard let through, and whether it may still read this. */
  held: (request: FastifyRequest) => { id: string; still: () => Promise<boolean> };
}

interface Stream {
  session: string;
  end: () => void;
}

/** Writes to one reader in order, each message only while the session may still hear it. */
function writerTo(reply: FastifyReply, still: () => Promise<boolean>, end: () => void) {
  let tail = Promise.resolve();
  const write = async (messages: readonly LiveMessage[]) => {
    const { raw } = reply;
    if (raw.writableEnded || !(await still())) return end();
    if (raw.writableLength > BEHIND) return end();
    raw.write(messages.map((message) => `data: ${message}\n\n`).join(''));
  };
  return (messages: readonly LiveMessage[]) => {
    // A session that cannot be asked about hears nothing more.
    tail = tail.then(() => write(messages)).catch(end);
  };
}

function open(reply: FastifyReply) {
  reply.hijack();
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    // Nothing follows the stream on its connection, so ending it closes it.
    Connection: 'close',
    // Nginx in front, ours or another's, passes each message on as it comes.
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  });
  reply.raw.write('retry: 3000\n\n');
}

/** `app` is behind the session guard. */
export function liveRoutes(app: FastifyInstance, { feed, designs }: LiveDeps, sessions: LiveSessions): void {
  const streams = new Set<Stream>();
  // Before the server waits for its connections to close: a deploy does not wait for readers.
  app.addHook('preClose', async () => {
    for (const stream of streams) stream.end();
  });
  const full = (session: string) =>
    streams.size >= streamLimits.total ||
    [...streams].filter((s) => s.session === session).length >= streamLimits.perSession;

  const listen = (request: FastifyRequest, reply: FastifyReply, project: string) => {
    const { id, still } = sessions.held(request);
    open(reply);
    // Silence here is normal: the server's limit on a quiet connection does not apply.
    request.raw.socket.setTimeout(0);
    const end = () => {
      if (!streams.delete(stream)) return;
      clearInterval(beat);
      stop();
      reply.raw.end();
    };
    const stream = { session: id, end };
    streams.add(stream);
    const send = writerTo(reply, still, end);
    const stop = feed.listen(project, send);
    const beat = setInterval(() => send(['beat']), liveBeatMs);
    reply.raw.on('close', end);
    send(['ready']);
  };

  app.get<{ Params: { project: string } }>('/api/v1/projects/:project/events', async (request, reply) => {
    const { project } = request.params;
    if (!projectPathPattern.test(project) || !(await designs.design(project)))
      return reply.code(404).send({ error: 'project_not_found', message: 'No such design.' });
    if (full(sessions.held(request).id))
      return reply.code(429).send({ error: 'too_many_streams', message: 'Too many pages are listening already.' });
    // A HEAD asks for the headers only, and gets no stream to hold open.
    if (request.method === 'HEAD') return reply.code(204).send();
    listen(request, reply, project);
    return reply;
  });
}
