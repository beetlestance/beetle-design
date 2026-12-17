/* The startup sample step: installs the sample project shipped in the image through the same checks
   as a push, unless BEETLE_DESIGN_SAMPLE=off. */
import type { DatabaseSync } from 'node:sqlite';
import { installSample, type SampleResult } from '../application/install-sample.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../adapters/images/sharp-images.js';
import { fsSample } from '../adapters/sample/fs-sample.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import type { ProjectStore } from '../ports/project-store.js';
import type { UploadStore } from '../ports/upload-store.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { Images } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';
import { systemRuntime } from './runtime.js';

interface SampleOptions {
  dataDir: string;
  sampleDir: string;
  /** Where committed blobs go; the data volume by default. */
  blobs?: BlobStore;
  runtime?: Runtime;
  images?: Images;
}

/** The SQLite database, or the stores the entry point opened. */
export type SampleSetup = SampleOptions &
  ({ db: DatabaseSync } | { stores: { uploads: UploadStore; projects: ProjectStore } });

export function runSample(options: SampleSetup): Promise<SampleResult> {
  const stores =
    'stores' in options
      ? options.stores
      : { uploads: sqliteUploadStore(options.db), projects: sqliteProjectStore(options.db) };
  return installSample({
    uploads: stores.uploads,
    blobs: options.blobs ?? fsBlobStore(options.dataDir),
    images: options.images ?? sharpImages(),
    runtime: options.runtime ?? systemRuntime,
    jobs: new Map(),
    projects: stores.projects,
    sample: fsSample(options.sampleDir, options.dataDir),
  });
}

/** One line for the startup log. A refused sample is a fault in this release, but not in the
    installation: startup warns with the reason and goes on, and the installation starts without it.
    The warning never contains "Sample project installed", which the CI smoke test looks for. */
export function describeSample(result: SampleResult): { line: string; warning: boolean } {
  switch (result.kind) {
    case 'current':
      return { line: 'Sample project is installed and current.', warning: false };
    case 'removed':
      return { line: 'Sample project was removed here; it is not installed again.', warning: false };
    case 'installed':
      return { line: `Sample project installed (revision ${result.label}).`, warning: false };
    case 'refused':
      return {
        line:
          `Warning: the sample project was refused, so this installation starts without it: ${result.reason} ` +
          'Startup tries again next time; set BEETLE_DESIGN_SAMPLE=off to skip it.',
        warning: true,
      };
  }
}
