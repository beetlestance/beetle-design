/* One request to the installation with the caller's token. A refusal is the API's own
   `{ error, message, problems? }`; anything else is said plainly, never shown as an answer. */
import { Failure } from './failure.js';
import type { Settings } from './settings.js';

export interface Request {
  method: string;
  /** From the origin, with its query. */
  path: string;
  body?: BodyInit;
  headers?: Record<string, string>;
}

interface Refusal {
  error: string;
  message: string;
  problems?: { path?: string; file?: string; line?: number; operation?: number; message: string }[];
}

const isRefusal = (value: unknown): value is Refusal =>
  typeof value === 'object' && value !== null && 'error' in value && 'message' in value;

const signIn = (server: string) => `Sign in with: beetle-design login ${server}`;

async function refused(response: Response, { server, token }: Settings): Promise<Failure> {
  const { status } = response;
  if (status >= 300 && status < 400)
    return new Failure(`${server} sent this to another sign-in page. Use the address programs reach it at.`, 3);
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Failure(`${server} answered ${status}, and not as Beetle Design does.`);
  }
  if (!isRefusal(body)) return new Failure(`${server} answered ${status}.`, 1, body);
  if (status === 401)
    return new Failure(`${token ? body.message : 'You are not signed in.'} ${signIn(server)}`, 3, body);
  return new Failure(body.message, 1, body);
}

export async function send(at: Settings, request: Request): Promise<Response> {
  const headers: Record<string, string> = { accept: '*/*', ...request.headers };
  if (at.token) headers.authorization = `Bearer ${at.token}`;
  const response = await fetch(at.server + request.path, {
    method: request.method,
    headers,
    redirect: 'manual',
    ...(request.body !== undefined && { body: request.body }),
    // Needed by fetch for a body that is read as it is sent.
    ...(request.body instanceof ReadableStream && { duplex: 'half' as const }),
  }).catch((error: unknown) => {
    const cause = (error as { cause?: { code?: string } }).cause?.code;
    throw new Failure(`${at.server} could not be reached${cause ? ` (${cause})` : ''}.`);
  });
  if (!response.ok) throw await refused(response, at);
  return response;
}

export async function sendJson<T>(at: Settings, method: string, path: string, body?: unknown): Promise<T> {
  const response = await send(at, {
    method,
    path: `/api/v1${path}`,
    ...(body !== undefined && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
  });
  return (response.status === 204 ? undefined : await response.json()) as T;
}
