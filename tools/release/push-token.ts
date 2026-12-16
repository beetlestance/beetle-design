// Loopback fixture only. Keep the generated token and browser session out of logs.
import { writeFile } from 'node:fs/promises';
import { checkPushTokenResponse, checkPushTokenStatus, checkSessionResponse } from '@beetle-design/contracts';

const [, , base, output] = process.argv;
if (!base || !output) throw new Error('Usage: push-token.ts <loopback origin> <token file>');
const origin = new URL(base);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1')
  throw new Error('The push token fixture requires a local installation.');

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(new URL(`/api/v1${path}`, origin), {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${init.method ?? 'GET'} ${path}: HTTP ${response.status}`);
  return response;
}

const sameOrigin = { origin: origin.origin, 'sec-fetch-site': 'same-origin' };
const session = await call('/session', {
  method: 'POST',
  headers: { ...sameOrigin, 'x-beetle-design': 'session', 'content-type': 'application/json' },
  body: '{}',
});
const parsedSession = checkSessionResponse(await session.json());
const cookie = session.headers.get('set-cookie')?.split(';', 1)[0];
if (!parsedSession.ok || !cookie) throw new Error('The installation did not issue a browser session.');

const status = await call('/push-token', { headers: { cookie } });
const etag = status.headers.get('etag');
if (!etag || !checkPushTokenStatus(await status.json()).ok) throw new Error('Unexpected push token status.');
const issued = await call('/push-token', {
  method: 'PUT',
  headers: { ...sameOrigin, cookie, 'if-match': etag, 'x-csrf-token': parsedSession.value.csrf },
});
const result = checkPushTokenResponse(await issued.json());
if (!result.ok) throw new Error('The installation did not issue a push token.');
await writeFile(output, result.value.token, { mode: 0o600, flag: 'wx' });
