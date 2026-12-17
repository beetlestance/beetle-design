/* Changed regions of two images of one project (comparison plan, Changed regions). Computed once
   per pair of hashes and kept in memory; one computation runs at a time, and a full queue answers
   busy instead of holding more decoded images in memory. */
import { limits } from '../domain/limits.js';
import {
  changedMask,
  mostDiffers,
  onlyIn,
  overlap,
  toPixels,
  workingRegions,
  workingSize,
  type Box,
  type Size,
} from '../domain/regions.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { BlobStore } from '../ports/blob-store.js';
import type { Rasters } from '../ports/images.js';
import type { ProjectStore } from '../ports/project-store.js';
import { boundedCache } from './bounded-cache.js';

export type RefusalCode = 'too_large' | 'undecodable' | 'timeout';

export interface ChangedRegions {
  before: string;
  after: string;
  outcome: 'same-bytes' | 'compared' | 'refused';
  reason: { code: RefusalCode; message: string } | null;
  visible: boolean | null;
  mostDiffers: boolean | null;
  regions: Box[];
  onlyBefore: Box[];
  onlyAfter: Box[];
}

export interface RegionOptions {
  blobs: Pick<BlobStore, 'read' | 'size'>;
  rasters: Rasters;
  /** The image limits a comparison accepts; the installation's own by default. */
  limits?: { bytes: number; side: number };
  /** Computations running or waiting before the service answers busy. */
  queue?: number;
  /** Results kept in memory; each is at most 24 boxes. */
  cached?: number;
}

export interface RegionService {
  /** The pair's regions, or undefined when the queue is full. */
  compare(before: string, after: string): Promise<ChangedRegions | undefined>;
}

const empty = { regions: [], onlyBefore: [], onlyAfter: [] };

const refused = (before: string, after: string, code: RefusalCode, message: string): ChangedRegions => ({
  before,
  after,
  outcome: 'refused',
  reason: { code, message },
  visible: null,
  mostDiffers: null,
  ...empty,
});

type Read = { ok: true; bytes: Uint8Array; size: Size } | { ok: false; code: RefusalCode; message: string };

async function readImage(options: RegionOptions, sha256: string, side: string): Promise<Read> {
  const bounds = options.limits ?? { bytes: limits.imageBytes, side: limits.imageSide };
  if ((await options.blobs.size(sha256)) > bounds.bytes)
    return { ok: false, code: 'too_large', message: `The ${side} image is over ${bounds.bytes} bytes.` };
  const bytes = await options.blobs.read(sha256);
  const size = await options.rasters.size(bytes);
  if (!size) return { ok: false, code: 'undecodable', message: `The ${side} image is not a readable PNG.` };
  if (size.width > bounds.side || size.height > bounds.side)
    return { ok: false, code: 'too_large', message: `The ${side} image is over ${bounds.side} px on a side.` };
  return { ok: true, bytes, size };
}

/** Changed boxes over the shared area, in After's pixels; empty when no pixel differs. */
async function shared(options: RegionOptions, before: Read & { ok: true }, after: Read & { ok: true }) {
  const area = overlap(before.size, after.size);
  const working = workingSize(area);
  const was = await options.rasters.raster(before.bytes, area, working);
  if (!was.ok) return was;
  const now = await options.rasters.raster(after.bytes, area, working);
  if (!now.ok) return now;
  const mask = changedMask({ ...working, pixels: was.pixels }, { ...working, pixels: now.pixels });
  const boxes = mask ? workingRegions(mask, working).map((box) => toPixels(box, working, area)) : [];
  return { ok: true as const, boxes };
}

async function compute(options: RegionOptions, before: string, after: string): Promise<ChangedRegions> {
  const was = await readImage(options, before, 'Before');
  if (!was.ok) return refused(before, after, was.code, was.message);
  const now = await readImage(options, after, 'After');
  if (!now.ok) return refused(before, after, now.code, now.message);
  const found = await shared(options, was, now);
  if (!found.ok) return refused(before, after, found.reason, found.message);
  const onlyBefore = onlyIn(was.size, now.size);
  const onlyAfter = onlyIn(now.size, was.size);
  return {
    before,
    after,
    outcome: 'compared',
    reason: null,
    visible: found.boxes.length + onlyBefore.length + onlyAfter.length > 0,
    mostDiffers: mostDiffers(found.boxes, now.size),
    regions: found.boxes,
    onlyBefore,
    onlyAfter,
  };
}

export function regionService(options: RegionOptions): RegionService {
  const cache = boundedCache<string, ChangedRegions>(options.cached ?? 2000);
  const running = new Map<string, Promise<ChangedRegions>>();
  const capacity = options.queue ?? 8;
  let tail: Promise<unknown> = Promise.resolve();

  const enqueue = (key: string, before: string, after: string) => {
    const work = tail.then(() => compute(options, before, after));
    tail = work.catch(() => undefined);
    const tracked = work
      .then((result) => {
        // A timeout depends on the moment, not on the images, so it is not kept.
        if (result.reason?.code !== 'timeout') cache.set(key, result);
        return result;
      })
      .finally(() => running.delete(key));
    running.set(key, tracked);
    return tracked;
  };

  return {
    async compare(before, after) {
      if (before === after)
        return { before, after, outcome: 'same-bytes', reason: null, visible: false, mostDiffers: false, ...empty };
      const key = `${before}:${after}`;
      const known = cache.get(key) ?? running.get(key);
      if (known) return known;
      if (running.size >= capacity) return undefined;
      return enqueue(key, before, after);
    },
  };
}

export interface RegionDeps {
  projects: Pick<ProjectStore, 'project' | 'projectImage'>;
  regions: RegionService;
}

/** Regions of two images that this project's revisions name; never of arbitrary hashes. */
export async function changedRegions(
  deps: RegionDeps,
  projectId: string,
  before: string,
  after: string,
): Promise<Outcome<ChangedRegions>> {
  if (!(await deps.projects.project(projectId))) return fail(404, 'project_not_found', 'No such project.');
  for (const [sha, side] of [
    [before, 'Before'],
    [after, 'After'],
  ] as const)
    if (!(await deps.projects.projectImage(projectId, sha)))
      return fail(404, 'image_not_found', `The ${side} image is not an image of this project's revisions.`);
  const result = await deps.regions.compare(before, after);
  if (!result) return fail(503, 'regions_busy', 'Changed regions are being worked out for other images; try again.');
  return { ok: true, value: result };
}
