import { writeFile } from 'node:fs/promises';
import { build } from 'tsup';
import { inlineScript, closedPolicy } from '../web/build/inline.js';
await build({
  entry: { main: 'worker/src/main.ts' },
  outDir: 'dist/worker',
  platform: 'node',
  removeNodeProtocol: false,
  target: 'node24',
  format: ['esm'],
  noExternal: [/^(?!sharp$)/],
  external: ['sharp'],
  splitting: false,
  clean: true,
});
const frame = await inlineScript('frame/worker.ts');
const driver = await inlineScript('driver.ts');
const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${closedPolicy([frame])}"><body><script>${frame.code}</script></body>`;
await writeFile('dist/worker/driver.js', driver.code + '\n;beetleDesignFrame.start(' + JSON.stringify(html) + ');');
