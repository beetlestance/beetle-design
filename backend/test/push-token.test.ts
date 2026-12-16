import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserHeaders, testInstallation } from './installation.js';

describe('push token management', () => {
  it('requires a session and CSRF, reveals a replacement once, and refuses stale writes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'beetle-design-push-token-'));
    const host = '127.0.0.1:4570';
    const { app, db, token } = testInstallation(dir, [host]);
    const url = '/api/v1/push-token';
    const bearer = { host, authorization: `Bearer ${token}` };
    try {
      expect((await app.inject({ url, headers: bearer })).statusCode).toBe(401);
      const browser = await browserHeaders(app, host);
      const status = await app.inject({ url, headers: browser });
      expect(status.json()).toEqual({ configured: true });
      const etag = String(status.headers.etag);
      const put = (headers: Record<string, string>) => app.inject({ method: 'PUT', url, headers });
      expect((await put({ ...bearer, 'if-match': etag })).statusCode).toBe(401);
      expect((await put({ ...browser, 'if-match': etag, 'x-csrf-token': 'wrong' })).statusCode).toBe(403);
      expect((await put(browser)).statusCode).toBe(428);
      const issued = await put({ ...browser, 'if-match': etag });
      expect(issued.statusCode).toBe(200);
      expect(issued.headers['cache-control']).toBe('no-store');
      expect(issued.headers.etag).not.toBe(etag);
      const replacement = issued.json().token as string;
      expect(replacement).toMatch(/^bdp_[A-Za-z0-9_-]{43}$/);
      expect(replacement).not.toBe(token);
      expect((await put({ ...browser, 'if-match': etag })).statusCode).toBe(412);
      expect((await app.inject({ url, headers: browser })).json()).toEqual({ configured: true });
      const upload = (value: string) =>
        app.inject({
          url: '/api/v1/uploads/0123456789abcdef0123456789abcdef',
          headers: { host, authorization: `Bearer ${value}` },
        });
      expect((await upload(token)).statusCode).toBe(401);
      expect((await upload(replacement)).json().error).toBe('upload_not_found');
    } finally {
      await app.close();
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
