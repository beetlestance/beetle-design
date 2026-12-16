/* The per-route whole-request limit: a body that has not arrived in time is answered 408 and its
   socket closed, except on the route that is exempt (imports, which get 30 minutes). */
import Fastify from 'fastify';
import { connect } from 'node:net';
import { bodyDeadline } from '../src/adapters/http/body-deadline.js';

async function server() {
  const app = Fastify();
  const deadline = bodyDeadline(100, (request) => request.url.startsWith('/exempt'));
  app.addHook('onRequest', async (request, reply) => deadline.start(request, reply));
  app.addHook('onResponse', async (request) => deadline.stop(request));
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_r, body, done) => done(null, body));
  for (const path of ['/slow', '/exempt']) app.post(path, async () => ({ ok: true }));
  await app.listen({ host: '127.0.0.1', port: 0 });
  return { app, port: (app.server.address() as { port: number }).port };
}

/** Sends headers and part of a 10-byte body, then waits; answers what came back within `wait` ms. */
function partial(port: number, path: string, wait: number): Promise<string> {
  return new Promise((resolve) => {
    let answer = '';
    const socket = connect(port, '127.0.0.1', () =>
      socket.write(
        `POST ${path} HTTP/1.1\r\nHost: x\r\nContent-Type: application/octet-stream\r\nContent-Length: 10\r\n\r\nab`,
      ),
    );
    socket.setEncoding('latin1');
    socket.on('data', (chunk: string) => (answer += chunk));
    const done = () => resolve(answer || 'open');
    socket.on('close', done);
    setTimeout(() => {
      socket.destroy();
      done();
    }, wait);
  });
}

describe('body deadline', () => {
  it('answers 408 when a body does not arrive in time, and leaves the exempt route alone', async () => {
    const { app, port } = await server();
    try {
      expect(await partial(port, '/slow', 1000)).toMatch(/^HTTP\/1\.1 408 .*"error":"request_timeout"/s);
      expect(await partial(port, '/exempt', 400)).toBe('open');
    } finally {
      await app.close();
    }
  });
});
