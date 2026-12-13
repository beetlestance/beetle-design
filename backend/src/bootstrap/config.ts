import { join } from 'node:path';

export interface Config {
  dataDir: string;
  databasePath: string;
  listenHost: string;
  listenPort: number;
  origin: URL;
  /** `local`: loopback only, browsers get a session automatically. `network`: HTTPS, paired browsers. */
  access: 'local' | 'network';
  /** Whether setup installs the sample project; `BEETLE_DESIGN_SAMPLE` on (default) or off. */
  sample: boolean;
  /** Where the image keeps the sample bundle. */
  sampleDir: string;
}

const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Network access must be chosen, never a side effect of one address (decision 015). */
function accessFor(env: NodeJS.ProcessEnv, origin: URL): 'local' | 'network' {
  const access = env.BEETLE_DESIGN_ACCESS ?? 'local';
  if (access !== 'local' && access !== 'network')
    throw new Error(`BEETLE_DESIGN_ACCESS must be local or network, got "${access}"`);
  const bind = env.BEETLE_DESIGN_BIND ?? '127.0.0.1';
  if (access === 'local' && (!loopback.has(origin.hostname) || !loopback.has(bind)))
    throw new Error(
      'network_access_required: BEETLE_DESIGN_ORIGIN or BEETLE_DESIGN_BIND is not loopback; set BEETLE_DESIGN_ACCESS=network',
    );
  if (access === 'network' && origin.protocol !== 'https:')
    throw new Error('BEETLE_DESIGN_ACCESS=network needs an https:// BEETLE_DESIGN_ORIGIN');
  return access;
}

function sampleOn(env: NodeJS.ProcessEnv): boolean {
  const value = env.BEETLE_DESIGN_SAMPLE ?? 'on';
  if (value !== 'on' && value !== 'off') throw new Error(`BEETLE_DESIGN_SAMPLE must be on or off, got "${value}"`);
  return value === 'on';
}

function port(value: string, name: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`${name} must be a port number, got "${value}"`);
  return n;
}

/** Reads the environment once at start; any invalid value stops the process with its name. */
export function readConfig(env: NodeJS.ProcessEnv): Config {
  const dataDir = env.BEETLE_DESIGN_DATA ?? '/data';
  const origin = new URL(env.BEETLE_DESIGN_ORIGIN ?? 'http://127.0.0.1:4570');
  if (origin.pathname !== '/' || origin.search || origin.hash)
    throw new Error('BEETLE_DESIGN_ORIGIN must be scheme, host and port only');
  return {
    dataDir,
    databasePath: join(dataDir, 'backend', 'design.sqlite'),
    listenHost: env.BEETLE_DESIGN_LISTEN_HOST ?? '0.0.0.0',
    listenPort: port(env.BEETLE_DESIGN_LISTEN_PORT ?? '4571', 'BEETLE_DESIGN_LISTEN_PORT'),
    origin,
    access: accessFor(env, origin),
    sample: sampleOn(env),
    sampleDir: env.BEETLE_DESIGN_SAMPLE_DIR ?? '/app/sample',
  };
}

/** readConfig for the entry points: a bad value prints one line naming it and exits 2. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  try {
    return readConfig(env);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(2);
  }
}
