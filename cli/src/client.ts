/* HTTP client for one installation. Every answer is checked against its contract. */
import { checkErrorResponse, type Check } from '@beetle-design/contracts';

export class InstallationError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface Client {
  call<T>(method: string, path: string, check: Check<T>, body?: unknown): Promise<T>;
  /** Like `call`, with extra request headers; also answers the response's ETag. */
  exchange<T>(request: Exchange<T>): Promise<{ value: T; etag: string | undefined }>;
}

export interface Exchange<T> {
  method: string;
  path: string;
  check: Check<T>;
  body?: unknown;
  headers?: Record<string, string>;
}

const retryable = (status: number) => status === 0 || status >= 500 || status === 429;

interface Answer {
  status: number;
  body: unknown;
  etag?: string | undefined;
}

async function once(url: string, init: RequestInit): Promise<Answer> {
  try {
    const response = await fetch(url, init);
    const etag = response.headers.get('etag') ?? undefined;
    return { status: response.status, body: await response.json().catch(() => undefined), etag };
  } catch (cause) {
    return { status: 0, body: { error: 'unreachable', message: `No answer from ${url}: ${(cause as Error).message}` } };
  }
}

function failure(status: number, body: unknown): InstallationError {
  const parsed = checkErrorResponse(body);
  if (parsed.ok) return new InstallationError(parsed.value.error, parsed.value.message, status);
  return new InstallationError(
    'unexpected_answer',
    `The installation answered ${status} without an error body.`,
    status,
  );
}

function requestInit(method: string, token: string, body: unknown, headers: Record<string, string>): RequestInit {
  const raw = body instanceof Uint8Array;
  return {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json',
      ...(body === undefined ? {} : { 'content-type': raw ? 'application/octet-stream' : 'application/json' }),
      ...headers,
    },
    body: body === undefined ? null : raw ? (body as BodyInit) : JSON.stringify(body),
  };
}

/** Retries a request that got no answer or a server error, up to three attempts. */
export function client(
  base: URL,
  token: string,
  sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)),
): Client {
  async function exchange<T>({ method, path, check, body, headers = {} }: Exchange<T>) {
    const init = requestInit(method, token, body, headers);
    let answer = await once(new URL(`/api/v1${path}`, base).href, init);
    for (let attempt = 1; attempt < 3 && retryable(answer.status); attempt++) {
      await sleep(500 * attempt);
      answer = await once(new URL(`/api/v1${path}`, base).href, init);
    }
    if (answer.status < 200 || answer.status > 299) throw failure(answer.status, answer.body);
    const checked = check(answer.body);
    if (!checked.ok) throw new InstallationError('unexpected_answer', checked.errors.join('; '), answer.status);
    return { value: checked.value, etag: answer.etag };
  }
  return {
    exchange,
    call: async <T>(method: string, path: string, check: Check<T>, body?: unknown) =>
      (await exchange({ method, path, check, body })).value,
  };
}
