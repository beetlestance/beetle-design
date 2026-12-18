import { build } from 'tsup';

// One bundle per entry with everything inlined except sharp, whose native libvips build the image
// installs into /app/node_modules for its own platform (Dockerfile, backend-deps). `copy-blobs`
// is the operator's copy to S3-compatible storage (docs/system/storage.md); `import-sqlite` their
// import into PostgreSQL (docs/system/database.md); `backup` and `restore` the default installation's
// archive (docs/system/database.md#backup-and-restore). `pg-native`, the driver's optional native
// binding, is never loaded: the pure JavaScript client is used.
await build({
  entry: {
    main: 'backend/src/bootstrap/main.ts',
    'copy-blobs': 'backend/src/bootstrap/copy-blobs.ts',
    'import-sqlite': 'backend/src/bootstrap/import-sqlite.ts',
    backup: 'backend/src/bootstrap/backup.ts',
    restore: 'backend/src/bootstrap/restore.ts',
  },
  outDir: 'dist/backend',
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  bundle: true,
  noExternal: [/^(?!(sharp|pg-native)$)/],
  external: ['sharp', 'pg-native'],
  removeNodeProtocol: false,
  splitting: false,
  clean: true,
  banner: {
    js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
  },
});
