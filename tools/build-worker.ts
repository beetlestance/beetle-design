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
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
/** axe-core's licence notice, which its licence (MPL-2.0) keeps with every copy; minifying drops it. */
async function axeNotice() {
  const source = await readFile(
    createRequire(new URL('../web/package.json', import.meta.url)).resolve('axe-core/axe.min.js'),
    'utf8',
  );
  const notice = /^\/\*![^]*?\*\/\n/.exec(source)?.[0];
  if (!notice?.includes('Mozilla Public')) throw new Error('axe-core has no licence notice to keep');
  return notice;
}

const frame = await inlineScript('frame/worker.ts', await axeNotice());
const driver = await inlineScript('driver.ts');
// It runs in a bare page: a library that reads `process`, such as React, would stop it before it starts.
if (/\bprocess\.env\b/.test(driver.code)) throw new Error('web/driver.ts imports code that is not for a bare page');
// The page is titled and names its language, so the checks do not report the renderer's own page.
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Design frame</title><meta http-equiv="Content-Security-Policy" content="${closedPolicy([frame])}"><body><script>${frame.code}</script></body>`;
await writeFile('dist/worker/driver.js', driver.code + '\n;beetleDesignFrame.start(' + JSON.stringify(html) + ');');
