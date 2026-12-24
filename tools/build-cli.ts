import { readFile } from 'node:fs/promises';
import { build } from 'tsup';
import { uncovered } from '../cli/src/coverage.js';

// One file for Node 22 or later with nothing to install; the backend serves it (docs/system/cli.md).
const problems = uncovered();
if (problems.length) throw new Error(`The command does not match contracts/operations.json:\n${problems.join('\n')}`);

await build({
  entry: { cli: 'cli/src/main.ts' },
  outDir: 'dist',
  outExtension: () => ({ js: '.mjs' }),
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  bundle: true,
  noExternal: [/.*/],
  removeNodeProtocol: false,
  splitting: false,
  treeshake: true,
  clean: false,
  banner: { js: '#!/usr/bin/env node' },
});

const marks = (await readFile('dist/cli.mjs', 'utf8')).split('__BEETLE_DESIGN_SERVER__').length - 1;
if (marks !== 1) throw new Error(`dist/cli.mjs has ${marks} places for the installation's address, not one.`);
