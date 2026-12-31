import { checkDesignResults, type DesignAnalysisRequest, type DesignResults } from '@beetle-design/contracts';
import { ApiError, csrfToken, write, signed } from '../../app/api.js';
import type { Design } from './model.js';
import { pathOf } from './data.js';
export async function analyse(
  design: Design,
  request: DesignAnalysisRequest,
  signal: AbortSignal,
  progress?: (data: DesignResults) => void,
) {
  if (!design.project) throw new Error('Save this design before running checks.');
  const direction = design.direction ? '?direction=' + encodeURIComponent(design.direction) : '';
  const path = pathOf(design.project) + '/versions/' + design.versionId + '/analysis' + direction;
  if (progress) {
    const { response } = await signed(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok || !response.body) throw new Error('Renderer unavailable.');
    return readRun(response.body, progress);
  }
  const csrf = await csrfToken();
  const body = JSON.stringify(request);
  return inTurn(signal, () =>
    write(
      path,
      { method: 'POST', headers: { 'content-type': 'application/json' }, csrf, body, signal },
      checkDesignResults,
    ),
  );
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });

/** A renderer that is busy with other work is asked again until it is this request's turn, so the
    progress on view goes on. One that cannot be reached is an error at once. */
async function inTurn<T>(signal: AbortSignal, ask: () => Promise<T>): Promise<T> {
  for (;;) {
    try {
      return await ask();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'renderer_busy') throw error;
      await pause((error.retryAfter ?? 2) * 1000, signal);
    }
  }
}

async function readRun(body: ReadableStream<Uint8Array>, progress: (data: DesignResults) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error('Break UI was interrupted.');
      const lines = (pending + decoder.decode(value, { stream: true })).split('\n');
      pending = lines.pop()!;
      for (const line of lines) {
        // Empty while the run waits its turn or has nothing new.
        if (!line) continue;
        const item = checkDesignResults(JSON.parse(line));
        if (!item.ok) throw new Error('Invalid Break UI response.');
        const result = item.value.results[0]?.result;
        if (result && 'state' in result && result.state === 'done') return item.value;
        progress(item.value);
      }
    }
  } finally {
    await reader.cancel();
  }
}
