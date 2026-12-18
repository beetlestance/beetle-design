/* Global setup of the screen-reader runs: imports the ten-case project into the installation the
   config's web servers started, with a push token from the browser API (tools/release/push-token.ts,
   run as a child process so it works the same on macOS and Windows). */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { TEN_CASES_PROJECT, tenCasesZip } from './ten-cases.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
export const ORIGIN = 'http://127.0.0.1:4570';

async function pushToken(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'beetle-design-sr-'));
  try {
    const file = join(dir, 'token');
    await promisify(execFile)(process.execPath, ['--import', 'tsx', 'tools/release/push-token.ts', ORIGIN, file], {
      cwd: root,
      timeout: 60_000,
    });
    return (await readFile(file, 'utf8')).trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function json(response: Response): Promise<Record<string, unknown>> {
  const body = (await response.json()) as Record<string, unknown>;
  if (!response.ok) throw new Error(`${response.url} answered ${response.status}: ${JSON.stringify(body)}`);
  return body;
}

/** Polls the upload until it is sealed; refused or two minutes is an error. */
async function sealed(id: string, auth: Record<string, string>): Promise<void> {
  for (let n = 0; n < 120; n++) {
    const status = JSON.stringify(await json(await fetch(`${ORIGIN}/api/v1/uploads/${id}`, { headers: auth })));
    if (status.includes('"state":"sealed"')) return;
    if (status.includes('"state":"refused"')) throw new Error(`The ten-case import was refused: ${status}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('The ten-case import did not finish in two minutes.');
}

export default async function install(): Promise<void> {
  const auth = { authorization: `Bearer ${await pushToken()}` };
  const answer = await json(
    await fetch(`${ORIGIN}/api/v1/imports/bundle?project=${TEN_CASES_PROJECT}`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/zip' },
      body: new Uint8Array(tenCasesZip('screen-readers')),
    }),
  );
  const id = (answer.upload as { id?: unknown } | undefined)?.id;
  if (typeof id !== 'string') throw new Error(`Unexpected import answer: ${JSON.stringify(answer)}`);
  await sealed(id, auth);
}
