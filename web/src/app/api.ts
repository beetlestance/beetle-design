import { checkErrorResponse as isError, type Check } from '@beetle-design/contracts';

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

/** GETs one /api/v1 path and checks the body against its contract; nothing unchecked reaches a view. */
export async function getJson<T>(path: string, check: Check<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { headers: { accept: 'application/json' } });
  } catch {
    throw new ApiError('unreachable', 'Beetle Design is not answering.');
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const failure = isError(body);
    throw failure.ok
      ? new ApiError(failure.value.error, failure.value.message, response.status)
      : new ApiError('unreachable', 'Beetle Design is not answering.', response.status);
  }
  const result = check(body);
  if (!result.ok)
    throw new ApiError('bad_response', `The installation sent an unexpected answer: ${result.errors[0] ?? ''}`);
  return result.value;
}
