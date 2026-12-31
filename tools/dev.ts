/** One loopback installation per worktree and port. Keep it independent of deployment settings. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer as createListener } from 'node:net';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const arg = process.argv[2] ?? '4570';
if (arg === '--help') {
  console.log('npm run dev -- [web-port]  Starts web and API on loopback (default 4570 and 4571).');
  console.log('Uses .agent-work/dev-<web-port> and builds missing preview and CLI files. Ctrl+C stops both.');
  process.exit(0);
}
const port = Number(arg);
if (!/^\d+$/.test(arg) || port < 1024 || port > 65534 || process.argv.length > 3)
  throw new Error('Use npm run dev -- <web port from 1024 to 65534>. The next port serves the API.');

const host = '127.0.0.1';
const origin = `http://${host}:${port}`;
const data = resolve('.agent-work', `dev-${port}`);
for (const key of Object.keys(process.env)) if (key.startsWith('BEETLE_DESIGN_')) delete process.env[key];
Object.assign(process.env, {
  BEETLE_DESIGN_DATA: data,
  BEETLE_DESIGN_LISTEN_HOST: host,
  BEETLE_DESIGN_LISTEN_PORT: String(port + 1),
  BEETLE_DESIGN_ORIGIN: origin,
  BEETLE_DESIGN_SAMPLE_DIR: 'backend/sample',
  BEETLE_DESIGN_SAMPLE_DESIGN_DIR: 'backend/sample-design',
  BEETLE_DESIGN_PREVIEW_FILE: 'dist/preview.html',
  BEETLE_DESIGN_CLI_FILE: 'dist/cli.mjs',
});

function prepare(file: string, script: string) {
  if (existsSync(file)) return;
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Start with npm run dev.');
  const result = spawnSync(process.execPath, [npm, 'run', script], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// Check both ports before opening stores or sweeping staging in a worktree already in use.
async function available(candidate: number) {
  const listener = createListener();
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(candidate, host, () => listener.close((error) => (error ? reject(error) : resolve())));
  });
}

prepare('dist/preview.html', 'build:web');
prepare('dist/cli.mjs', 'build:cli');

await Promise.all([available(port), available(port + 1)]);

// The backend owns shutdown and waits for its stores to close. Listen only once it has bound its port.
await import('../backend/src/bootstrap/main.js');
const web = await createServer({ configFile: 'web/vite.config.ts', server: { host, port, strictPort: true } });
try {
  await web.listen();
  console.log(JSON.stringify({ web: origin, api: `http://${host}:${port + 1}/api/v1`, data }));
} catch (error) {
  console.error(error);
  await web.close();
  process.exit(1);
}
