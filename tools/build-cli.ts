import { build } from 'tsup';

// One self-contained file: contracts and Ajv's runtime helpers are inlined.
await build({
  entry: { 'beetle-design': 'cli/src/main.ts' },
  outDir: 'dist/cli',
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  bundle: true,
  noExternal: [/.*/],
  removeNodeProtocol: false,
  splitting: false,
  clean: true,
  banner: {
    js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
  },
});
