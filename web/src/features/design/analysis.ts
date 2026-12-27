import { checkDesignResults, type DesignAnalysisRequest, type DesignResults } from '@beetle-design/contracts';
import { csrfToken, write, signed } from '../../app/api.js';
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
  return write(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      csrf: await csrfToken(),
      body: JSON.stringify(request),
      signal,
    },
    checkDesignResults,
  );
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
