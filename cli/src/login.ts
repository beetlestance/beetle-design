/* Signing in from the command line: the browser sign-in MCP clients use (OAuth 2.1 with PKCE), so a
   person approves the permissions on the consent screen and gets an ordinary token, kept for this
   installation. `--token` keeps one made on the tokens page, read from standard input. */
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { bytesOf } from './call.js';
import { Failure, wrong } from './failure.js';
import { sendJson } from './http.js';
import { keptFile, readKept, writeKept, type Settings } from './settings.js';

const waitMs = 10 * 60_000;
const callback = '/callback';

interface Metadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
}

async function ask<T>(url: string, init?: RequestInit): Promise<T | undefined> {
  const response = await fetch(url, { redirect: 'manual', ...init }).catch(() => undefined);
  if (!response) throw new Failure(`${new URL(url).origin} could not be reached.`);
  const body = (await response.json().catch(() => undefined)) as (T & { error_description?: string }) | undefined;
  if (response.ok && body) return body;
  if (response.status === 400 || response.status === 429 || response.status === 503)
    throw new Failure(body?.error_description ?? `The installation answered ${response.status}.`);
  return undefined;
}

async function discover(server: string): Promise<Metadata> {
  const found = await ask<Metadata>(`${server}/.well-known/oauth-authorization-server`);
  if (!found?.token_endpoint)
    throw new Failure(
      `${server} does not offer a sign-in for programs. If a proxy stands before it, use the address programs reach it at.`,
    );
  // The code and verifier go only to the installation that was named.
  if (new URL(found.token_endpoint).origin !== server || new URL(found.registration_endpoint).origin !== server)
    throw new Failure(`Programs sign in at another address: beetle-design login ${new URL(found.issuer).origin}`);
  return found;
}

async function register(at: Metadata): Promise<string> {
  const made = await ask<{ client_id: string }>(at.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Beetle Design command',
      redirect_uris: [`http://127.0.0.1${callback}`],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code'],
      response_types: ['code'],
    }),
  });
  if (!made?.client_id) throw new Failure('The installation did not register this command.');
  return made.client_id;
}

const page = (words: string) =>
  `<!doctype html><meta charset="utf-8"><title>Beetle Design</title><meta name="color-scheme" content="light dark"><p style="font:16px system-ui;margin:15vh auto;max-width:30em">${words}</p>`;

/** Whether this is the return the command waits for: its own state, and this installation's name. */
const isReturn = ({ pathname, searchParams: query }: URL, state: string, issuer: string) =>
  pathname === callback && query.get('state') === state && [null, issuer].includes(query.get('iss'));

const wordsFor = (ours: boolean, code: string | null) =>
  ours ? (code ? 'Signed in.' : 'Not signed in.') : 'This is not the sign-in the command waits for.';

/** Waits for the browser to come back with the code. A return with another state is not ours. */
function returned(server: Server, state: string, issuer: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Failure('Nobody approved the sign-in within 10 minutes.', 3)), waitMs);
    server.on('request', (request, response) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const { searchParams: query } = url;
      const ours = isReturn(url, state, issuer);
      const code = query.get('code');
      response.writeHead(ours ? 200 : 400, { 'content-type': 'text/html; charset=utf-8', connection: 'close' });
      response.end(page(`${wordsFor(ours, code)} You can close this page.`));
      if (!ours) return;
      clearTimeout(timer);
      if (code) resolve(code);
      else reject(new Failure(query.get('error_description') ?? 'The sign-in was refused.', 3));
    });
  });
}

function open(url: string): void {
  const [program, args]: [string, string[]] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
        : ['xdg-open', [url]];
  // The address is printed too, so a computer without a browser is no failure.
  execFile(program, args, () => undefined);
}

async function throughBrowser(server: string, clientId: string, at: Metadata, show: boolean) {
  const verifier = randomBytes(48).toString('base64url');
  const state = randomBytes(24).toString('base64url');
  const listener = createServer();
  await new Promise<void>((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const redirectUri = `http://127.0.0.1:${(listener.address() as AddressInfo).port}${callback}`;
  const url = new URL(at.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    state,
  }).toString();
  console.error(
    `Approve the sign-in in your browser. To send screenshots, tick "Upload" there too.\n\n  ${url.href}\n`,
  );
  if (show) open(url.href);
  try {
    const code = await returned(listener, state, at.issuer);
    const form = { grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: clientId };
    const answer = await ask<{ access_token: string; expires_in: number }>(at.token_endpoint, {
      method: 'POST',
      body: new URLSearchParams({ ...form, code_verifier: verifier }),
    });
    if (!answer?.access_token) throw new Failure(`${server} gave no token.`);
    return { token: answer.access_token, expiresAt: new Date(Date.now() + answer.expires_in * 1000).toISOString() };
  } finally {
    listener.close();
    listener.closeAllConnections();
  }
}

export async function login(server: string, options: { token: boolean; browser: boolean }): Promise<void> {
  const kept = await readKept();
  const before = kept.installations[server];
  let made: { token: string; expiresAt?: string };
  let clientId = before?.clientId;
  if (options.token) {
    if (process.stdin.isTTY) throw wrong('Send the token on standard input: pbpaste | beetle-design login --token');
    made = { token: (await bytesOf('-')).toString('utf8').trim() };
  } else {
    const at = await discover(server);
    clientId ??= await register(at);
    made = await throughBrowser(server, clientId, at, options.browser);
  }
  const { projects } = await sendJson<{ projects: unknown[] }>(
    { server, project: undefined, token: made.token },
    'GET',
    '/projects',
  );
  kept.installations[server] = { ...made, ...(clientId && { clientId }) };
  await writeKept({ ...kept, server });
  const until = made.expiresAt ? ` until ${new Date(made.expiresAt).toLocaleDateString()}` : '';
  console.error(
    `Signed in to ${server}${until}. You can see ${projects.length} project${projects.length === 1 ? '' : 's'}.`,
  );
}

export async function logout({ server }: Settings): Promise<void> {
  const kept = await readKept();
  if (!kept.installations[server]?.token) return console.error(`Not signed in to ${server}.`);
  delete kept.installations[server];
  await writeKept(kept);
  console.error(
    `Forgot the token for ${server} (${keptFile()}). It works until it expires; revoke it at ${server}/tokens`,
  );
}
