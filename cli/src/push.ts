/* `push`: screenshots, as a .zip (a bundle, or Playwright's output) or a bundle folder, then waits
   until they are checked and published. */
import { openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import { sendFolder } from './bundle-folder.js';
import { Failure, wrong } from './failure.js';
import { send, sendJson } from './http.js';
import type { Settings } from './settings.js';

export interface Push {
  design?: string | undefined;
  revision?: string | undefined;
  /** Where a new project goes. */
  organisation?: string | undefined;
  format: string;
  dryRun: boolean;
  keep: boolean;
  /** Answer as soon as it is sent, before it is checked. */
  noWait: boolean;
}

interface Status {
  id: string;
  state: 'open' | 'checking' | 'sealed' | 'refused';
  reason?: string;
  images?: { checked: number; total: number };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Follows an upload until it is published; a refusal is a failure with its reason. */
export async function settled(at: Settings, id: string): Promise<Status> {
  for (let wait = 300; ; wait = Math.min(wait * 1.5, 5000)) {
    const status = await sendJson<Status>(at, 'GET', `/uploads/${id}`);
    if (status.state === 'sealed') return status;
    if (status.state === 'refused') throw new Failure(status.reason ?? 'The upload was refused.', 1, status);
    if (status.state === 'open')
      throw new Failure('The check was interrupted. Push again: files already sent are kept.');
    await pause(wait);
  }
}

async function sendZip(at: Settings, file: string, push: Push) {
  const query = new URLSearchParams();
  const { design, revision, organisation } = push;
  const asked = { project: at.project, organisation, design, revision };
  for (const [name, value] of Object.entries(asked)) if (value !== undefined) query.set(name, value);
  if (push.dryRun) query.set('dryRun', 'true');
  if (push.keep) query.set('keep', 'true');
  const response = await send(at, {
    method: 'POST',
    path: `/api/v1/imports/${encodeURIComponent(push.format)}${query.size ? `?${query}` : ''}`,
    // Read from disk as it is sent.
    body: await openAsBlob(file, { type: 'application/zip' }),
    headers: { 'content-type': 'application/zip' },
  });
  return (await response.json()) as { upload?: { id: string } };
}

/** Why these options do not go together, or with a folder. */
function misuse(at: Settings, folder: boolean, { design, revision, format, dryRun, keep }: Push): string | undefined {
  if (design && !at.project) return '--design needs --project too.';
  if (keep && !dryRun) return '--keep goes with --dry-run.';
  if (folder && (dryRun || revision || format !== 'bundle')) return '--dry-run, --revision and --format need a .zip.';
  return undefined;
}

export async function push(at: Settings, path: string | undefined, options: Push): Promise<unknown> {
  if (!path) throw wrong('push needs a .zip or a bundle folder.');
  const found = await stat(path).catch(() => undefined);
  if (!found) throw wrong(`${path} was not found.`);
  const problem = misuse(at, found.isDirectory(), options);
  if (problem) throw wrong(problem);
  if (found.isDirectory()) {
    const { design, organisation } = options;
    const id = await sendFolder(at, path, { project: at.project, organisation, design });
    return options.noWait ? sendJson(at, 'GET', `/uploads/${id}`) : settled(at, id);
  }
  const answer = await sendZip(at, path, options);
  return answer.upload && !options.noWait ? settled(at, answer.upload.id) : answer;
}
