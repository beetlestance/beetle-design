import { saveAnalysis } from './render-analysis.js';
import { createConnection } from 'node:net';
import { checkDesignResults, checkDesignResultsFindRequest, COMPARE_RUN } from '@beetle-design/contracts';
import { channel, type Channel } from '@beetle-design/contracts/render';
import { differingFrom } from './carried-approvals.js';
import { findDesignResults, keepDesignResults, type ResultDeps } from './design-results.js';
import { readFiles, type Place, type WorkspaceDeps } from './direction-files.js';

export type Pair = Place & { version: string; against: string };
type Deps = ResultDeps & WorkspaceDeps;

/** Only the backend chooses a project, files, and hashes. The socket is never exposed via HTTP. */
export async function renderPair(deps: Deps, pair: Pair, signal: AbortSignal, only?: Set<string>) {
  const { project, version, against } = pair;
  const before = await readFiles(deps, { project }, against);
  const after = await readFiles(deps, pair, version);
  if (!before.ok || !after.ok) return;
  const diff = await differingFrom(deps, pair, { version: after.value.version.id, against: before.value.version.id });
  if (!diff.ok) return;
  const screens = diff.value.screens.filter((s) => !only || only.has(s.screen) || s.moved?.length);
  if (!screens.length) return;
  signal.throwIfAborted();
  const socket = createConnection({
    path: process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock',
    signal,
  });
  const wire = channel(socket);
  const allowed = new Map(screens.map((s) => [s.screen, s]));
  const valid = (name: string) => {
    const [type, run, old, next, id, state] = name.split('|');
    const entry = allowed.get(id ?? '');
    if (!entry || type !== 's' || run !== String(COMPARE_RUN) || next !== entry.after) return false;
    return entry.before === old || entry.moved?.some((m) => m.state === state && m.from.some((f) => f.before === old));
  };
  try {
    await wire.send([before.value, after.value, { screens }, project]);
    await receive(deps, project, wire, valid);
  } finally {
    socket.destroy();
  }
}

async function receive(deps: Deps, project: string, wire: Channel, valid: (name: string) => boolean | undefined) {
  let asked = new Set<string>();
  for (;;) {
    const message = await wire.read();
    if (message === 'done') return;
    if (isAnalysis(message)) {
      await saveAnalysis(deps, project, message.analysis);
      continue;
    }
    const lookup = checkDesignResultsFindRequest(message);
    if (lookup.ok) {
      const { names } = lookup.value;
      if (!allowedLookup(names, valid)) throw new Error('Invalid render lookup');
      asked = new Set(names);
      const known = await findDesignResults(deps, project, names);
      if (!known.ok) return;
      await wire.send(known.value);
    } else {
      const batch = checkDesignResults(message);
      if (!batch.ok || !batch.value.results.every((r) => asked.has(r.name) && /^worker\/[a-f0-9]{40}$/.test(r.browser)))
        throw new Error('Invalid worker result');
      const saved = await keepDesignResults(deps, project, batch.value);
      if (!saved.ok) throw new Error('Failed to store drawing');
    }
  }
}

function isAnalysis(value: unknown): value is { analysis: unknown } {
  return !!value && typeof value === 'object' && 'analysis' in value;
}
function allowedLookup(names: string[], valid: (name: string) => boolean | undefined) {
  return names.length <= 128 && names.every(valid);
}
