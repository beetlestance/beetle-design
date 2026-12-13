import { join } from 'node:path';

export interface Config {
  dataDir: string;
  databasePath: string;
  listenHost: string;
  listenPort: number;
  origin: URL;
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
  };
}
