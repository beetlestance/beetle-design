/* Setup's sample step: installs the sample project shipped in the image through the same checks
   as a push, unless BEETLE_DESIGN_SAMPLE=off. */
import type { DatabaseSync } from 'node:sqlite';
import { installSample, type SampleResult } from '../application/install-sample.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../adapters/images/sharp-images.js';
import { fsSample } from '../adapters/sample/fs-sample.js';
import { sqliteProjectStore } from '../adapters/sqlite/project-store.js';
import { sqliteUploadStore } from '../adapters/sqlite/upload-store.js';
import type { Images } from '../ports/images.js';
import type { Runtime } from '../ports/runtime.js';
import { systemRuntime } from './runtime.js';

export interface SampleSetup {
  db: DatabaseSync;
  dataDir: string;
  sampleDir: string;
  runtime?: Runtime;
  images?: Images;
}

export function runSample(options: SampleSetup): Promise<SampleResult> {
  return installSample({
    uploads: sqliteUploadStore(options.db),
    blobs: fsBlobStore(options.dataDir),
    images: options.images ?? sharpImages(),
    runtime: options.runtime ?? systemRuntime,
    jobs: new Map(),
    projects: sqliteProjectStore(options.db),
    sample: fsSample(options.sampleDir, options.dataDir),
  });
}

/** One line for the setup log. A refused sample is a fault in this release, so setup fails. */
export function describeSample(result: SampleResult): { line: string; ok: boolean } {
  switch (result.kind) {
    case 'current':
      return { line: 'Sample project is installed and current.', ok: true };
    case 'removed':
      return { line: 'Sample project was removed here; it is not installed again.', ok: true };
    case 'installed':
      return { line: `Sample project installed (revision ${result.label}).`, ok: true };
    case 'refused':
      return {
        line: `Sample project could not be installed: ${result.reason} Set BEETLE_DESIGN_SAMPLE=off to skip it.`,
        ok: false,
      };
  }
}
