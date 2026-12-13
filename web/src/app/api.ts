import {
  checkErrorResponse as isError,
  checkSessionResponse,
  type Check,
  type SessionResponse,
} from '@beetle-design/contracts';

/** A failed call, with the API's own error code when it sent one. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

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
    throw unreachable();
  }
  return { response, body: await response.json().catch(() => undefined) };
}

function failure(response: Response, body: unknown): ApiError {
  const parsed = isError(body);
  return parsed.ok
    ? new ApiError(parsed.value.error, parsed.value.message, response.status)
    : unreachable(response.status);
}

function checked<T>(body: unknown, check: Check<T>): T {
  const result = check(body);
  if (!result.ok)
    throw new ApiError('bad_response', `The installation sent an unexpected answer: ${result.errors[0] ?? ''}`);
  return result.value;
}

/** Starts a browser session (decision 015). On loopback no code is needed; over a network the
    pairing code from `setup pair` is. The cookie is HttpOnly, so the page never sees it. */
export async function startSession(pairingCode?: string): Promise<SessionResponse> {
  const { response, body } = await call('/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-beetle-design': 'session' },
    body: JSON.stringify(pairingCode ? { pairingCode } : {}),
  });
  if (!response.ok) throw failure(response, body);
  return checked(body, checkSessionResponse);
}

/** GETs one /api/v1 path and checks the body against its contract; nothing unchecked reaches a view.
    Without a session on loopback it starts one and asks once more. */
export async function getJson<T>(path: string, check: Check<T>): Promise<T> {
  let answer = await call(path);
  if (answer.response.status === 401 && isError(answer.body).ok) {
    const code = (answer.body as { error: string }).error;
    if (code === 'session_required') {
      await startSession();
      answer = await call(path);
    }
  }
  if (!answer.response.ok) throw failure(answer.response, answer.body);
  return checked(answer.body, check);
}

/** The CSRF token of this browser's session, starting one on loopback if there is none. */
async function csrfToken(): Promise<string> {
  const answer = await call('/session');
  const parsed = isError(answer.body);
  if (answer.response.status === 401 && parsed.ok && parsed.value.error === 'session_required')
    return (await startSession()).csrf;
  if (!answer.response.ok) throw failure(answer.response, answer.body);
  return checked(answer.body, checkSessionResponse).csrf;
}

/** DELETEs one /api/v1 path with the session's CSRF token; anything but 204 is an ApiError. */
export async function deletePath(path: string): Promise<void> {
  const csrf = await csrfToken();
  const { response, body } = await call(path, { method: 'DELETE', headers: { 'x-csrf-token': csrf } });
  if (response.status !== 204) throw failure(response, body);
}
