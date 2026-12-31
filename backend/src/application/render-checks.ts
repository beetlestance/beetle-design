/* What Checks lists for a version (docs/system/api.md): the renderer puts it together from the
   files and what is kept, with the page's own code. It only reads: nothing is drawn or kept. */
import { createConnection } from 'node:net';
import {
  checkDesignChecksResponse,
  checkDesignResultsFindRequest,
  type DesignChecksResponse,
} from '@beetle-design/contracts';
import { channel } from '@beetle-design/contracts/render';
import type { Outcome } from '../domain/upload.js';
import type { DesignReviewStore } from '../ports/design-review-store.js';
import { openManifest } from './design.js';
import { findDesignResults, type ResultDeps } from './design-results.js';
import { waysOf } from './design-ways.js';
import { readManifest, type Place, type VersionFiles, type WorkspaceDeps } from './direction-files.js';
import { ASKED_MS, takePlace } from './render-places.js';

export type CheckListDeps = WorkspaceDeps & ResultDeps & { designReviews: DesignReviewStore };

/** What the list depends on besides the files and the kept results. */
async function saidOf(deps: CheckListDeps, project: string, { version, files }: VersionFiles) {
  const [largestText, review, ways] = await Promise.all([
    deps.designs.largestText(project),
    // The design's own, also for a direction, as Checks reads them.
    deps.designReviews.read(project),
    waysOf(version.id, new Map(files.map((f) => [f.path, f.text]))),
  ]);
  return {
    ...(largestText === 200 ? {} : { largestText }),
    ways: ways.findings,
    sorting: {
      entries: review.sorted,
      comments: review.comments.map(({ id, status }) => ({ id, status })),
    },
  };
}

/** The kept results of the names the renderer asks for. */
async function kept(deps: CheckListDeps, project: string, message: unknown) {
  const lookup = checkDesignResultsFindRequest(message);
  if (!lookup.ok || !lookup.value.names.every((n) => /^[cub]\|/.test(n))) throw new Error('Invalid list lookup');
  const found = await findDesignResults(deps, project, lookup.value.names);
  if (!found.ok) throw new Error('No such design');
  return found.value.results;
}

async function ask(
  deps: CheckListDeps,
  { project, direction }: Place,
  opened: VersionFiles,
  signal: AbortSignal,
): Promise<DesignChecksResponse> {
  const { id } = opened.version;
  const said = await saidOf(deps, project, opened);
  const path = process.env.BEETLE_DESIGN_RENDER_SOCKET ?? '/run/render/compare.sock';
  const socket = createConnection({ path, signal: AbortSignal.any([signal, AbortSignal.timeout(ASKED_MS)]) });
  const wire = channel(socket);
  try {
    await wire.send(['list', id, said, project, direction]);
    for (;;) {
      const message = await wire.read();
      if (message === 'files') await wire.send(opened);
      else if (typeof message === 'object' && message !== null && 'list' in message) {
        const answer = checkDesignChecksResponse({ ...(message.list as object), version: id });
        if (!answer.ok) throw new Error('Invalid list');
        return answer.value;
      } else await wire.send(await kept(deps, project, message));
    }
  } finally {
    socket.destroy();
  }
}

type Manifest = Parameters<typeof openManifest>[1];
type Going = { answer: Promise<DesignChecksResponse>; stop: AbortController; waiting: number };

/** Those being put together: asked for again meanwhile, one answer serves all. */
const going = new Map<string, Going>();

async function inTurn(deps: CheckListDeps, at: Place, manifest: Manifest, signal: AbortSignal) {
  const leave = await takePlace(signal);
  try {
    const opened = await openManifest(deps, manifest);
    signal.throwIfAborted();
    return await ask(deps, at, opened, signal);
  } finally {
    leave();
  }
}

function start(deps: CheckListDeps, key: string, at: Place, manifest: Manifest): Going {
  const stop = new AbortController();
  const answer = inTurn(deps, at, manifest, stop.signal).finally(() => {
    if (going.get(key)?.stop === stop) going.delete(key);
  });
  const job = { answer, stop, waiting: 0 };
  going.set(key, job);
  return job;
}

/** The request's own answer; the job stops when nobody waits for it any more. */
async function wait(key: string, job: Going, signal: AbortSignal) {
  job.waiting += 1;
  const gone = () => {
    job.waiting -= 1;
    if (job.waiting > 0) return;
    if (going.get(key) === job) going.delete(key);
    job.stop.abort();
  };
  signal.addEventListener('abort', gone, { once: true });
  try {
    return await job.answer;
  } finally {
    signal.removeEventListener('abort', gone);
  }
}

export async function renderChecks(
  deps: CheckListDeps,
  target: Place & { version: string },
  signal: AbortSignal,
): Promise<Outcome<DesignChecksResponse>> {
  const manifest = await readManifest(deps, target, target.version);
  signal.throwIfAborted();
  if (!manifest.ok) return manifest;
  const key = JSON.stringify([target.project, target.direction, manifest.value.version.id]);
  const job = going.get(key) ?? start(deps, key, target, manifest.value);
  return { ok: true, value: await wait(key, job, signal) };
}
