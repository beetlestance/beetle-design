import { createConnection } from 'node:net';
import { checkDesignResults, type DesignAnalysisRequest } from '@beetle-design/contracts';
import { channel, QUIET_MS } from '@beetle-design/contracts/render';
import { keepDesignResults, type ResultDeps } from './design-results.js';
import { openManifest } from './design.js';
import { ASKED_MS, takePlace } from './render-places.js';
import type { Job } from './render-pair.js';
import { readManifest, type Place, type WorkspaceDeps } from './direction-files.js';

async function saveAnalysis(deps: ResultDeps, project: string, message: unknown) {
  const batch = checkDesignResults(message);
  if (
    !batch.ok ||
    !batch.value.results.every(
      (r) =>
        /^[cub]\|/.test(r.name) &&
        r.browser === 'Chromium renderer' &&
        (!('state' in r.result) || r.result.state === 'done'),
    )
  )
    throw new Error('Invalid analysis');
  const { results } = batch.value;
  for (let i = 0; i < results.length; i += 200) {
    const stored = await keepDesignResults(deps, project, { results: results.slice(i, i + 200) });
    if (!stored.ok) throw new Error('Could not save analysis');
  }
  return batch.value;
}

export async function renderAnalysis(
  deps: WorkspaceDeps & ResultDeps,
  target: Place & { version: string },
  query: DesignAnalysisRequest,
  signal: AbortSignal,
  progress?: (chunk: string) => void,
) {
  // A Break UI run says how far it is as it goes, so it waits its turn however long that is.
  const run = query.kind === 'break';
  const leave = await takePlace(signal, run ? Infinity : undefined);
  try {
    const manifest = await readManifest(deps, target, target.version);
    if (!manifest.ok) return manifest;
    signal.throwIfAborted();
    const socket = createConnection({
      path: process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock',
      signal: run ? signal : AbortSignal.any([signal, AbortSignal.timeout(ASKED_MS)]),
    });
    const wire = channel(socket);
    try {
      await wire.send(['analysis', manifest.value.version.id, query, target.project, target.direction]);
      let message = await wire.read();
      if (message === 'files') {
        await wire.send(await openManifest(deps, manifest.value));
        message = await wire.read();
      }
      while (isProgress(message)) {
        const partial = checkDesignResults(message.progress);
        if (!partial.ok) throw new Error('Invalid progress');
        progress?.(JSON.stringify(partial.value) + '\n');
        message = await wire.read();
      }
      return { ok: true as const, value: await saveAnalysis(deps, target.project, message) };
    } finally {
      socket.destroy();
    }
  } finally {
    leave();
  }
}

import { checkDesignResultsFindRequest } from '@beetle-design/contracts';
import { findDesignResults } from './design-results.js';

/** Names the renderer may ask for at once: those of a hundred checks, with room to spare. */
const ASKED_NAMES = 400;

export async function fillAnalysis(
  deps: WorkspaceDeps & ResultDeps,
  project: string,
  version: string,
  { signal, saved }: Job,
) {
  const manifest = await readManifest(deps, { project }, version);
  if (!manifest.ok) return;
  const socket = createConnection({
    path: process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock',
    signal,
  });
  const wire = channel(socket);
  socket.setTimeout(QUIET_MS);
  try {
    await wire.send(['sweep', version, null, project]);
    for (;;) {
      const message = await wire.read();
      if (message === 'done') return;
      if (message === 'files') {
        await wire.send(await openManifest(deps, manifest.value));
        continue;
      }
      const lookup = checkDesignResultsFindRequest(message);
      if (!lookup.ok) {
        saved((await saveAnalysis(deps, project, message)).results.length);
        continue;
      }
      const { names } = lookup.value;
      if (names.length > ASKED_NAMES || !names.every((n) => /^[cu]\|/.test(n)))
        throw new Error('Invalid analysis lookup');
      const found = await findDesignResults(deps, project, names);
      if (!found.ok) return;
      await wire.send(found.value.results.map((r) => [r.name, !('loads' in r.result) || r.result.loads]));
    }
  } finally {
    socket.destroy();
  }
}
function isProgress(message: unknown): message is { progress: unknown } {
  return !!message && typeof message === 'object' && 'progress' in message;
}
