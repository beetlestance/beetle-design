import { mkdtempSync, rmSync } from 'node:fs';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkErrorResponse } from '@beetle-design/contracts';
import { serverLimits } from '../src/adapters/http/server.js';
import { browserHeaders, testInstallation } from './installation.js';

const host = '127.0.0.1:4570';
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-http-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Node's header types allow one Host and Origin; injection sends each array item as its own header. */
const repeated = (headers: Record<string, string | string[]>) => headers as Record<string, string>;
const installation = (hosts: readonly string[] = [host]) => testInstallation(dir, hosts);

/** Sends raw bytes to a listening server and returns the whole answer as text. */
function rawRequest(port: number, text: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1', () => socket.end(text));
    let answer = '';
    socket.setEncoding('latin1');
    socket.on('data', (chunk: string) => (answer += chunk));
    socket.on('close', () => resolve(answer));
    socket.on('error', reject);
  });
}

describe('server limits', () => {
  it('sets timeouts and caps connections on the Node server', () => {
    const { app } = installation();
    expect(app.server.requestTimeout).toBe(serverLimits.requestTimeout);
    expect(app.server.headersTimeout).toBe(serverLimits.headersTimeout);
    expect(app.server.keepAliveTimeout).toBe(serverLimits.keepAliveTimeout);
    expect(app.server.timeout).toBe(serverLimits.connectionTimeout);
    expect(app.server.maxRequestsPerSocket).toBe(serverLimits.maxRequestsPerSocket);
    expect(app.server.maxConnections).toBe(serverLimits.maxConnections);
    // Headers must arrive well before an 8 MiB body can, and the body has the longest limit.
    expect(serverLimits.headersTimeout).toBeLessThan(serverLimits.bodyTimeout);
    // Node's own limit is the import route's 30 minutes; every other route keeps 5 (body-deadline.ts).
    expect([serverLimits.bodyTimeout, serverLimits.requestTimeout]).toEqual([300_000, 1_800_000]);
  });
});

describe('repeated and oversized headers', () => {
  it('refuses a repeated Host, even when both values are allowed', async () => {
    const { app } = installation();
    const res = await app.inject({ url: '/api/v1/health', headers: repeated({ host: [host, host] }) });
    expect(res.statusCode).toBe(400);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(checkErrorResponse(res.json())).toMatchObject({ ok: true, value: { error: 'duplicate_header' } });
  });

  it('refuses a repeated Origin', async () => {
    const { app } = installation();
    const origin = ['http://127.0.0.1:4570', 'http://evil.example'];
    const res = await app.inject({ url: '/api/v1/health', headers: repeated({ host, origin }) });
    expect([res.statusCode, res.json().error]).toEqual([400, 'duplicate_header']);
  });

  it('refuses headers over 16 KiB in total', async () => {
    const { app } = installation();
    const res = await app.inject({ url: '/api/v1/health', headers: { host, 'x-pad': 'a'.repeat(17 * 1024) } });
    expect([res.statusCode, res.json().error]).toEqual([431, 'headers_too_large']);
  });

  it('answers raw repeats and oversized headers on a real socket with fixed bodies', async () => {
    const { app } = installation(['127.0.0.1']);
    await app.listen({ host: '127.0.0.1', port: 0 });
    try {
      const { port } = app.server.address() as AddressInfo;
      const repeated = await rawRequest(
        port,
        'GET /api/v1/health HTTP/1.1\r\nHost: 127.0.0.1\r\nHost: 127.0.0.1\r\n\r\n',
      );
      expect(repeated).toMatch(/^HTTP\/1\.1 400 /);
      expect(repeated).toContain('"error":"duplicate_header"');
      const pad = 'a'.repeat(20 * 1024);
      const huge = await rawRequest(port, `GET /api/v1/health HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Pad: ${pad}\r\n\r\n`);
      expect(huge).toMatch(/^HTTP\/1\.1 431 /);
      expect(huge.slice(huge.indexOf('\r\n\r\n') + 4)).toBe(
        JSON.stringify({ error: 'headers_too_large', message: 'The request headers are larger than 16 KiB.' }),
      );
    } finally {
      await app.close();
    }
  });
});

describe('fixed error bodies', () => {
  it('answers invalid JSON with a fixed sentence, not the parser text', async () => {
    const { app, token } = installation();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      headers: { host, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      payload: '{"files": [',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'invalid_request', message: 'The body is not valid JSON.' });
  });

  it('answers a forbidden __proto__ key and an empty JSON body with fixed sentences', async () => {
    const { app, token } = installation();
    const headers = { host, authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const proto = await app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: '{"__proto__":{}}' });
    expect(proto.json()).toEqual({ error: 'invalid_request', message: 'The body is not valid JSON.' });
    const empty = await app.inject({ method: 'POST', url: '/api/v1/uploads', headers, payload: '' });
    expect(empty.json()).toEqual({ error: 'invalid_request', message: 'The JSON body is empty.' });
  });

  it('answers a body over the limit and an unknown media type with stable codes', async () => {
    const { app, token } = installation();
    const auth = { host, authorization: `Bearer ${token}` };
    const big = await app.inject({
      method: 'POST',
      url: `/api/v1/uploads/${'a'.repeat(32)}/seal`,
      headers: { ...auth, 'content-type': 'application/json' },
      payload: JSON.stringify({ pad: 'a'.repeat(1024 * 1024) }),
    });
    expect(big.statusCode).toBe(413);
    expect(big.json()).toEqual({
      error: 'body_too_large',
      message: 'The request body is larger than this operation accepts.',
    });
    const media = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads',
      headers: { ...auth, 'content-type': 'text/x-unknown' },
      payload: 'hello',
    });
    expect([media.statusCode, media.json().error]).toEqual([415, 'unsupported_media_type']);
  });

  it('never puts a thrown message, path or stack in a 500 body', async () => {
    const { app, db } = installation();
    const secret = 'ENOENT: open /srv/secret/design.sqlite';
    // Every route declares its roles (route-access.ts), so the failure comes from inside a real one:
    // signing out deletes the session, and the database refuses with the secret in its message.
    const headers = await browserHeaders(app, host);
    db.exec(`CREATE TRIGGER boom BEFORE DELETE ON sessions BEGIN SELECT RAISE(ABORT, '${secret}'); END;`);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const res = await app.inject({ method: 'DELETE', url: '/api/v1/session', headers });
      expect(res.statusCode).toBe(500);
      expect(res.json()).toEqual({
        error: 'internal_error',
        message: 'The request failed inside the backend; see its log.',
      });
      expect(res.body).not.toMatch(/secret|ENOENT|at /);
      expect(logged).toHaveBeenCalledOnce();
    } finally {
      logged.mockRestore();
    }
  });

  it('answers a malformed path with a fixed sentence that does not echo it', async () => {
    const { app, token } = installation();
    const res = await app.inject({
      url: '/api/v1/uploads/%E0%A4%A',
      headers: { host, authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(400);
    expect(res.body).not.toContain('%E0');
    expect(res.json().error).toBe('invalid_request');
  });
});
