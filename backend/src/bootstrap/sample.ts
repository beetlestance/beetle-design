/* The startup sample step: the one-time move of the sample from project `sample` to `_sample`, then
   the sample project shipped in the image, installed through the same checks as a push, unless
   BEETLE_DESIGN_SAMPLE=off. */
import type { DatabaseSync } from 'node:sqlite';
import { installSample, sampleProjectId, type SampleDeps, type SampleResult } from '../application/install-sample.js';
import { formerSampleId, moveSample, type MoveDeps, type MoveResult } from '../application/move-sample.js';
import { fsBlobStore } from '../adapters/blobs/fs-blob-store.js';
import { sharpImages } from '../adapters/images/sharp-images.js';
import { fsSample, fsSampleDesign } from '../adapters/sample/fs-sample.js';
import { sqliteDesignStore } from '../adapters/sqlite/design-store.js';
import { installSampleDesign, sampleDesignId, type SampleDesignResult } from '../application/install-sample-design.js';
import type { DesignStore } from '../ports/design-store.js';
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
  sampleDesignDir: string;
  /** Where committed blobs go; the data volume by default. */
  blobs?: BlobStore;
  runtime?: Runtime;
  images?: Images;
}

/** The SQLite database, or the stores the entry point opened. */
export type SampleSetup = SampleOptions &
  ({ db: DatabaseSync } | { stores: { uploads: UploadStore; projects: ProjectStore; designs: DesignStore } });

function sampleDeps(options: SampleSetup): SampleDeps & MoveDeps {
  const stores =
    'stores' in options
      ? options.stores
      : {
          uploads: sqliteUploadStore(options.db),
          projects: sqliteProjectStore(options.db),
          designs: sqliteDesignStore(options.db),
        };
  return {
    uploads: stores.uploads,
    designs: stores.designs,
    blobs: options.blobs ?? fsBlobStore(options.dataDir),
    images: options.images ?? sharpImages(),
    runtime: options.runtime ?? systemRuntime,
    jobs: new Map(),
    projects: stores.projects,
    sample: fsSample(options.sampleDir, options.dataDir),
  };
}

export function runSample(options: SampleSetup): Promise<SampleResult> {
  return installSample(sampleDeps(options));
}

export function runSampleDesign(options: SampleSetup): Promise<SampleDesignResult> {
  return installSampleDesign({
    designs: 'stores' in options ? options.stores.designs : sqliteDesignStore(options.db),
    blobs: options.blobs ?? fsBlobStore(options.dataDir),
    runtime: options.runtime ?? systemRuntime,
    sample: fsSampleDesign(options.sampleDesignDir, options.dataDir),
  });
}

export function runMove(options: SampleSetup): Promise<MoveResult> {
  return moveSample(sampleDeps(options));
}

const revisions = (n: number) => `${n} ${n === 1 ? 'revision' : 'revisions'}`;

/** One line for the startup log about the move; none once it has run, or when there was nothing
    to move. A refused move is a warning: startup leaves both ids as they were, skips the install
    and tries again next time. */
export function describeMove(result: MoveResult): { line: string; warning: boolean } | undefined {
  const from = `project ${formerSampleId}`;
  switch (result.kind) {
    case 'done':
    case 'absent':
      return undefined;
    case 'moved':
      return {
        line: `Sample move: ${from} (${revisions(result.revisions)}) is now ${sampleProjectId}.`,
        warning: false,
      };
    case 'kept':
      return {
        line: `Sample move: ${from} has ${revisions(result.pushed)} pushed by the owner, so it stays theirs.`,
        warning: false,
      };
    case 'refused':
      return {
        line: `Warning: the sample could not move from ${from} to ${sampleProjectId}: ${result.reason} Startup tries again next time.`,
        warning: true,
      };
  }
}

/** One line for the startup log. A refused sample is a fault in this release, but not in the
    installation: startup warns with the reason and goes on, and the installation starts without it.
    The warning never contains "Sample project installed". */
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

/** One line for the startup log about the sample design (D2); a refused one is a warning and the
    installation starts without it. */
export function describeSampleDesign(result: SampleDesignResult): { line: string; warning: boolean } {
  const id = sampleDesignId;
  switch (result.kind) {
    case 'current':
      return { line: `Sample design ${id} is installed and current.`, warning: false };
    case 'removed':
      return { line: `Sample design ${id} was removed here; it is not installed again.`, warning: false };
    case 'kept':
      return {
        line: `Sample design ${id} is kept as it is: it was changed here, or is from before screens were folders.`,
        warning: false,
      };
    case 'installed':
      return { line: `Sample design ${id} installed.`, warning: false };
    case 'updated':
      return { line: `Sample design ${id} updated to this release's files as a new named version.`, warning: false };
    case 'refused':
      return {
        line: `Warning: the sample design was refused, and any installed one stays as it was: ${result.reason}`,
        warning: true,
      };
  }
}
