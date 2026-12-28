/* Which installation, project and token a command uses. A token is kept in the home folder per
   installation, readable by its owner alone; `.beetle-design` in a project folder names only the
   address and the project, so it can be committed. */
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Failure, wrong } from './failure.js';

export const projectFile = '.beetle-design';

interface Kept {
  /** Used when nothing else names an installation: the last one signed in to. */
  server?: string;
  installations: Record<string, { token?: string; expiresAt?: string; clientId?: string }>;
}

export interface Chosen {
  server?: string | undefined;
  project?: string | undefined;
}

/** What `.beetle-design` says, and the folder it is in. */
interface Here extends Chosen {
  folder?: string | undefined;
  root?: string;
}

const folder = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'beetle-design');
export const keptFile = () => join(folder(), 'cli.json');

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

async function readJson(file: string): Promise<unknown> {
  const text = await readFile(file, 'utf8').catch((error: unknown) => {
    if (codeOf(error) === 'ENOENT' || codeOf(error) === 'EISDIR') return undefined;
    throw new Failure(`${file} could not be read (${codeOf(error)}).`);
  });
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Failure(`${file} is not valid JSON.`);
  }
}

export async function readKept(): Promise<Kept> {
  const kept = (await readJson(keptFile())) as Partial<Kept> | undefined;
  return { ...kept, installations: kept?.installations ?? {} };
}

/** Written beside the file and moved into place, so an interrupted write loses no token. */
export async function writeKept(kept: Kept): Promise<void> {
  await mkdir(folder(), { recursive: true, mode: 0o700 });
  const next = `${keptFile()}.${process.pid}`;
  await writeFile(next, `${JSON.stringify(kept, null, 2)}\n`, { mode: 0o600 });
  await chmod(next, 0o600);
  await rename(next, keptFile());
}

const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** A name without a dot, such as a container's: it exists only on a private network. */
const inside = /^[a-z][a-z0-9_-]*$/;

/** An installation's origin; a token travels unencrypted only on this computer or a private network. */
export function originOf(address: string): string {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw wrong(`"${address}" is not an address, such as https://design.example.com.`);
  }
  const near = loopback.has(url.hostname) || inside.test(url.hostname);
  if (url.protocol === 'https:' || (url.protocol === 'http:' && near)) return url.origin;
  throw wrong(
    `${address} must start with https:// (http:// only for this computer, or a name without a dot, such as a container’s).`,
  );
}

/** The nearest `.beetle-design` from here upwards. */
async function projectSettings(): Promise<Here> {
  for (let at = resolve('.'); ; at = dirname(at)) {
    const found = (await readJson(join(at, projectFile))) as Record<string, unknown> | undefined;
    if (found) {
      const text = (name: string) => (typeof found[name] === 'string' ? found[name] : undefined);
      if ('token' in found)
        throw new Failure(`${join(at, projectFile)} holds a token. Remove it, and revoke the token.`);
      return { server: text('server'), project: text('project'), folder: text('folder'), root: at };
    }
    if (dirname(at) === at) return {};
  }
}

/** Written into the file when an installation serves it. */
const servedBy = '__BEETLE_DESIGN_SERVER__';
const served = () => (servedBy.startsWith('http') ? servedBy : undefined);

export interface Settings {
  server: string;
  project: string | undefined;
  token: string | undefined;
  /** Where `sync` writes when no folder is given: `.beetle-design`'s `folder`, else `design`, in
      `root`, the folder that file is in. */
  design?: { folder: string; root: string | undefined };
}

/** The first of these that is set. */
const first = (...given: (string | undefined)[]) => given.find((value) => value);

export async function settings(asked: Chosen): Promise<Settings> {
  const [kept, here] = await Promise.all([readKept(), projectSettings()]);
  const { BEETLE_DESIGN_URL, BEETLE_DESIGN_PROJECT, BEETLE_DESIGN_TOKEN: given } = process.env;
  const own = first(asked.server, BEETLE_DESIGN_URL);
  const usual = first(kept.server, served());
  const address = first(own, here.server, usual);
  if (!address) throw wrong('Name the installation: beetle-design login https://design.example.com');
  const server = originOf(address);
  // A project folder may come from anyone: it must not choose where a token from the environment goes.
  if (given && !own && server !== usual)
    throw wrong(
      `Set BEETLE_DESIGN_URL too: a ${projectFile} file alone does not decide where BEETLE_DESIGN_TOKEN is sent.`,
    );
  const project = first(asked.project, BEETLE_DESIGN_PROJECT, here.project);
  const design = { folder: here.folder || 'design', root: here.root };
  return { server, project, token: first(given, kept.installations[server]?.token), design };
}
