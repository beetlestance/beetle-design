import {
  checkErrorResponse as isError,
  checkSessionResponse,
  type Check,
  type SessionResponse,
} from '@beetle-design/contracts';
import { checkVersion } from './upgrade.js';

/** A failed call, with the API's own error code when it sent one. */
/** Ends the sign-in provider's own session too, then shows the sign-in page. */
export const SIGN_OUT = '/api/v1/auth/oidc/sign-out';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
    /** Seconds the installation asked to wait before trying again (`Retry-After`), when it said. */
    readonly retryAfter?: number,
    /** A finer reason the installation gave, such as an entry's `wildcard`. */
    readonly reason?: string,
  ) {
    super(message);
  }

  /** What was wrong, file by file, when the installation listed it. */
  problems?: readonly { path?: string | undefined; message: string }[];
}

// A failed response to a write may have been lost after the server committed it.
export const unconfirmedWrite = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'unreachable' || error.code === 'bad_response' || (error.status ?? 0) >= 500);

/** The installation itself says there is no such thing, so asking again gets the same answer. A 404
    that is not one of its answers, such as a proxy's, is `unreachable` and may pass. */
export const notFound = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 404 && error.code !== 'unreachable';

const unreachable = (status?: number) => new ApiError('unreachable', 'Beetle Design is not answering.', status);

async function call(path: string, init: RequestInit = {}): Promise<{ response: Response; body: unknown }> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { accept: 'application/json', ...init.headers },
    });
  } catch {
    init.signal?.throwIfAborted();
    throw unreachable();
  }
  if (response.ok && response.headers.get('content-type')?.startsWith('application/x-ndjson'))
    return { response, body: undefined };
  const body: unknown = await response.json().catch(() => undefined);
  init.signal?.throwIfAborted();
  return { response, body };
}

/** `Retry-After` in seconds, bounded to a minute; a date or anything else is ignored. */
function retryAfterOf(response: Response): number | undefined {
  const header = response.headers.get('retry-after');
  const value = header === null || header.trim() === '' ? NaN : Number(header);
  return Number.isInteger(value) && value >= 0 ? Math.min(value, 60) : undefined;
}

function failure(response: Response, body: unknown): ApiError {
  const parsed = isError(body);
  if (!parsed.ok) {
    void checkVersion();
    return unreachable(response.status);
  }
  const { error, message, reason, problems } = parsed.value;
  const failed = new ApiError(error, message, response.status, retryAfterOf(response), reason);
  if (problems) failed.problems = problems;
  return failed;
}

function checked<T>(body: unknown, check: Check<T>): T {
  const result = check(body);
  if (!result.ok) {
    // An installation upgraded under an open tab answers in a new shape.
    void checkVersion();
    throw new ApiError('bad_response', `The installation sent an unexpected answer: ${result.errors[0] ?? ''}`);
  }
  return result.value;
}

/** Starts a loopback browser session. The cookie is HttpOnly. */
export async function startSession(): Promise<SessionResponse> {
  const { response, body } = await call('/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-beetle-design': 'session' },
    body: '{}',
  });
  if (!response.ok) throw failure(response, body);
  const session = checked(body, checkSessionResponse);
  kept = Promise.resolve(session.csrf);
  return session;
}

/** GETs one /api/v1 path, starting a session on loopback and asking once more when there is none. */
async function getWithSession(
  path: string,
  signal?: AbortSignal,
  held?: string,
): Promise<{ response: Response; body: unknown }> {
  const init = { signal: signal ?? null, ...(held && { headers: { 'if-none-match': held } }) };
  let answer = await call(path, init);
  if (answer.response.status === 401 && isError(answer.body).ok) {
    const code = (answer.body as { error: string }).error;
    if (code === 'session_required') {
      await startSession();
      answer = await call(path, init);
    }
  }
  if (!answer.response.ok && !(held && answer.response.status === 304)) throw failure(answer.response, answer.body);
  return answer;
}

/** GETs one /api/v1 path and checks the body against its contract; nothing unchecked reaches a view.
    Without a session on loopback it starts one and asks once more. */
export async function getJson<T>(path: string, check: Check<T>, signal?: AbortSignal): Promise<T> {
  return checked((await getWithSession(path, signal)).body, check);
}

/** What the browser kept of one /api/v1 path, without asking the installation; undefined when it
    kept nothing that still reads. */
export async function getKept<T>(path: string, check: Check<T>): Promise<T | undefined> {
  try {
    const response = await fetch(`/api/v1${path}`, {
      cache: 'only-if-cached',
      mode: 'same-origin',
      headers: { accept: 'application/json' },
    });
    const read = response.ok ? check(await response.json()) : undefined;
    return read?.ok ? read.value : undefined;
  } catch {
    return undefined;
  }
}

/** GETs one /api/v1 path that answers a file, with the name the installation gives it. */
export async function getFile(path: string): Promise<{ file: Blob; name: string }> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { credentials: 'same-origin' });
  } catch {
    throw unreachable();
  }
  if (!response.ok) throw failure(response, await response.json().catch(() => undefined));
  const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1];
  return { file: await response.blob(), name: name ?? 'download' };
}

/** A body with the version it was read at, for a later write with `If-Match`. */
export interface Tagged<T> {
  value: T;
  etag: string;
}

function etagOf(response: Response): string {
  const etag = response.headers.get('etag');
  if (!etag) throw new ApiError('bad_response', 'The installation sent an answer without its version (ETag).');
  return etag;
}

/** Like `getJson`, and keeps the answer's `ETag`. */
export async function getTagged<T>(path: string, check: Check<T>): Promise<Tagged<T>> {
  const { response, body } = await getWithSession(path);
  return { value: checked(body, check), etag: etagOf(response) };
}

/** Like `getTagged` for one who holds the copy tagged `etag`: undefined while that is still the
    installation's, and nothing is downloaded. */
export async function getChanged<T>(path: string, check: Check<T>, etag?: string): Promise<Tagged<T> | undefined> {
  const { response, body } = await getWithSession(path, undefined, etag);
  if (response.status === 304) return undefined;
  return { value: checked(body, check), etag: etagOf(response) };
}

/** This page's copy of the session's CSRF token, in memory only; undefined until it is asked for. */
let kept: Promise<string> | undefined;
/** Tokens the installation has refused: a long task may still hold one. */
const refused = new Set<string>();

async function askToken(): Promise<string> {
  const answer = await call('/session');
  const parsed = isError(answer.body);
  if (answer.response.status === 401 && parsed.ok && parsed.value.error === 'session_required')
    return (await startSession()).csrf;
  if (!answer.response.ok) throw failure(answer.response, answer.body);
  return checked(answer.body, checkSessionResponse).csrf;
}

/** The CSRF token of this browser's session, asked for once a page; on loopback a session starts
    if there is none. */
export function csrfToken(): Promise<string> {
  if (kept) return kept;
  const asked = askToken().catch((error: unknown) => {
    kept = undefined;
    throw error;
  });
  kept = asked;
  return asked;
}

/** The answers that say the token sent no longer goes with this browser's session: another session
    replaced it (another account signed in), or, on loopback, there is none any more. Neither write
    was carried out. */
function tokenRefused({ response, body }: { response: Response; body: unknown }): boolean {
  const parsed = isError(body);
  if (!parsed.ok) return false;
  const { error } = parsed.value;
  return (
    (response.status === 403 && error === 'csrf_invalid') || (response.status === 401 && error === 'session_required')
  );
}

/** One write with the session's CSRF token. Refused for the token, it asks for the current one and
    sends the same request once more; `held` is a token the caller asked for earlier. */
export async function signed(path: string, init: RequestInit, held?: string) {
  const send = (csrf: string) => call(path, { ...init, headers: { ...init.headers, 'x-csrf-token': csrf } });
  const asked = held === undefined || refused.has(held) ? csrfToken() : undefined;
  const token = asked ? await asked : (held as string);
  const answer = await send(token);
  if (!tokenRefused(answer)) return answer;
  refused.add(token);
  // Forgotten once: writes refused together share the one that is asked next.
  if (kept && (await kept) === token) kept = undefined;
  return send(await csrfToken());
}

/** PUTs a JSON body with the session's CSRF token and `If-Match`; the answer is checked like a GET's. */
export async function putTagged<T>(path: string, value: unknown, etag: string, check: Check<T>): Promise<Tagged<T>> {
  const { response, body } = await signed(path, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'if-match': etag },
    body: JSON.stringify(value),
  });
  if (!response.ok) throw failure(response, body);
  return { value: checked(body, check), etag: etagOf(response) };
}

/** DELETEs one /api/v1 path with the session's CSRF token; anything but 204 is an ApiError. */
export async function deletePath(path: string): Promise<void> {
  const { response, body } = await signed(path, { method: 'DELETE' });
  if (response.status !== 204) throw failure(response, body);
}

/** One browser write with the session's CSRF token (from `csrfToken`), its answer checked against
    the contract; any status but 2xx is an ApiError. */
export async function write<T>(path: string, init: RequestInit & { csrf: string }, check: Check<T>): Promise<T> {
  const { csrf, ...rest } = init;
  const { response, body } = await signed(path, rest, csrf);
  if (!response.ok) throw failure(response, body);
  return checked(body, check);
}

/** A write with a JSON body and the session's CSRF token, where the page does not read the answer
    (it reads the list again); any status but 2xx is an ApiError. With `keepalive` it is sent although
    the page closes, up to the browser's 64 KiB. */
export async function sendJson(
  method: 'POST' | 'PATCH' | 'PUT',
  path: string,
  value: unknown,
  keepalive = false,
): Promise<void> {
  const { response, body } = await signed(path, {
    method,
    keepalive,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!response.ok) throw failure(response, body);
}
