import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { sharpImages } from '../src/adapters/images/sharp-images.js';
import { regionService, type RegionOptions } from '../src/application/changed-regions.js';
import type { Rasters } from '../src/ports/images.js';
import { workingRegions, workingSize, type Box } from '../src/domain/regions.js';

type Rect = [x: number, y: number, w: number, h: number, shade?: number];

/** A white RGBA canvas with dark rectangles, as raw pixels. */
function canvas(width: number, height: number, rects: Rect[]): Buffer {
  const pixels = Buffer.alloc(width * height * 4, 255);
  for (const [x, y, w, h, shade = 20] of rects)
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++) pixels.fill(shade, (row * width + col) * 4, (row * width + col) * 4 + 3);
  return pixels;
}

const png = (width: number, height: number, rects: Rect[], level = 6) =>
  sharp(canvas(width, height, rects), { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: level })
    .toBuffer();

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** An in-memory blob store over the given images, counting reads. */
function store(images: Buffer[]) {
  const blobs = new Map(images.map((bytes) => [sha(bytes), bytes]));
  const reads: string[] = [];
  return {
    reads,
    blobs: {
      read: async (hash: string) => {
        reads.push(hash);
        const bytes = blobs.get(hash);
        if (!bytes) throw new Error('no such blob');
        return bytes;
      },
      size: async (hash: string) => blobs.get(hash)?.length ?? 0,
    },
  };
}

async function compare(a: Buffer, b: Buffer, options: Partial<RegionOptions> = {}) {
  const { blobs, reads } = store([a, b]);
  const service = regionService({ blobs, rasters: sharpImages(), ...options });
  const result = await service.compare(sha(a), sha(b));
  if (!result) throw new Error('busy');
  return { result, reads, service };
}

describe('changed regions', () => {
  it('finds a moved block where it left and where it arrived, in After pixels', async () => {
    const { result } = await compare(await png(400, 300, [[50, 50, 40, 40]]), await png(400, 300, [[250, 60, 40, 40]]));
    expect(result).toMatchObject({ outcome: 'compared', reason: null, visible: true, mostDiffers: false });
    expect(result.regions).toEqual([
      { x: 50, y: 50, width: 40, height: 40 },
      { x: 250, y: 60, width: 40, height: 40 },
    ]);
    expect([result.onlyBefore, result.onlyAfter]).toEqual([[], []]);
  });

  it('keeps two separate edits apart and joins the pixels of one edit', async () => {
    const before = await png(600, 400, []);
    const after = await png(600, 400, [
      [20, 30, 10, 4],
      [33, 30, 10, 4],
      [500, 350, 30, 20],
    ]);
    const { result } = await compare(before, after);
    expect(result.regions).toEqual([
      { x: 20, y: 30, width: 23, height: 4 },
      { x: 500, y: 350, width: 30, height: 20 },
    ]);
  });

  it('reports an encoding-only change as not visible', async () => {
    const rects: Rect[] = [[10, 10, 100, 50]];
    const [a, b] = [await png(300, 200, rects, 9), await png(300, 200, rects, 1)];
    expect(sha(a)).not.toBe(sha(b));
    const { result } = await compare(a, b);
    expect(result).toMatchObject({ outcome: 'compared', visible: false, mostDiffers: false, regions: [] });
  });

  it('aligns different sizes at the top left and reports the area only one image has', async () => {
    const rects: Rect[] = [[10, 10, 50, 50]];
    const { result } = await compare(await png(400, 300, rects), await png(360, 380, rects));
    expect(result).toMatchObject({ outcome: 'compared', visible: true, regions: [] });
    expect(result.onlyBefore).toEqual([{ x: 360, y: 0, width: 40, height: 300 }]);
    expect(result.onlyAfter).toEqual([{ x: 0, y: 300, width: 360, height: 80 }]);
  });

  it('says most of the image differs when one region covers over half of After', async () => {
    const { result } = await compare(await png(200, 200, []), await png(200, 200, [[0, 0, 200, 150]]));
    expect(result).toMatchObject({ mostDiffers: true, regions: [{ x: 0, y: 0, width: 200, height: 150 }] });
  });

  it('returns at most 20 regions however many edits there are', async () => {
    const dots: Rect[] = Array.from({ length: 100 }, (_, i) => [(i % 10) * 60 + 5, Math.floor(i / 10) * 60 + 5, 3, 3]);
    const { result } = await compare(await png(600, 600, []), await png(600, 600, dots));
    expect(result.regions.length).toBeGreaterThan(0);
    expect(result.regions.length).toBeLessThanOrEqual(20);
    const covered = (x: number, y: number) =>
      result.regions.some((r) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height);
    expect(dots.every(([x, y]) => covered(x, y))).toBe(true);
  });

  it('scales a large pair to the working size and maps regions back to After pixels', async () => {
    const { result } = await compare(await png(2048, 2048, []), await png(2048, 2048, [[1000, 1000, 100, 100]]));
    expect(result.regions).toHaveLength(1);
    const { x, y, width, height } = result.regions[0] as Box;
    // One working pixel is two of After's: the box may grow by up to that on each side.
    for (const start of [x, y]) expect(start).toBeOneOf([998, 999, 1000]);
    for (const end of [x + width, y + height]) expect(end).toBeOneOf([1100, 1101, 1102]);
  });

  it('is deterministic', async () => {
    const a = await png(500, 400, [[40, 40, 80, 30]]);
    const b = await png(500, 400, [
      [44, 40, 80, 30],
      [300, 300, 9, 9, 120],
    ]);
    const first = (await compare(a, b)).result;
    const second = (await compare(a, b)).result;
    expect(second).toEqual(first);
  });

  it('answers equal hashes without reading or decoding anything', async () => {
    const a = await png(100, 100, []);
    const { blobs, reads } = store([a]);
    const result = await regionService({ blobs, rasters: sharpImages() }).compare(sha(a), sha(a));
    expect(result).toMatchObject({ outcome: 'same-bytes', visible: false, mostDiffers: false, regions: [] });
    expect(reads).toEqual([]);
  });

  it('refuses an image over the installation limits, with the reason', async () => {
    const wide = await png(16_385, 1, []);
    const { result } = await compare(await png(100, 1, []), wide);
    expect(result).toMatchObject({ outcome: 'refused', visible: null, mostDiffers: null, regions: [] });
    expect(result.reason).toEqual({ code: 'too_large', message: 'The After image is over 16384 px on a side.' });
    const small = await compare(await png(100, 100, []), await png(100, 100, [[1, 1, 5, 5]]), {
      limits: { bytes: 10, side: 16_384 },
    });
    expect(small.result.reason?.code).toBe('too_large');
  });

  it('refuses an image that fails to decode, with the reason', async () => {
    const good = await png(120, 80, [[5, 5, 10, 10]]);
    const corrupt = Buffer.from(good);
    corrupt.fill(7, 60, corrupt.length - 20);
    const { result } = await compare(good, corrupt);
    expect(result).toMatchObject({ outcome: 'refused', reason: { code: 'undecodable' }, visible: null });
    const jpeg = await sharp(canvas(20, 20, []), { raw: { width: 20, height: 20, channels: 4 } })
      .jpeg()
      .toBuffer();
    expect((await compare(good, jpeg)).result.reason).toEqual({
      code: 'undecodable',
      message: 'The After image is not a readable PNG.',
    });
  });

  it('keeps results by hash pair, but not a timeout', async () => {
    const a = await png(100, 100, []);
    const b = await png(100, 100, [[1, 1, 5, 5]]);
    const { result, reads, service } = await compare(a, b);
    await service.compare(sha(a), sha(b));
    expect(reads).toHaveLength(2);
    expect(result.regions).toHaveLength(1);
    const slow: Rasters = {
      size: sharpImages().size,
      raster: async () => ({ ok: false, reason: 'timeout', message: 'Reading the image took over 20 s.' }),
    };
    const timed = store([a, b]);
    const service2 = regionService({ blobs: timed.blobs, rasters: slow });
    expect((await service2.compare(sha(a), sha(b)))?.reason?.code).toBe('timeout');
    await service2.compare(sha(a), sha(b));
    expect(timed.reads).toHaveLength(4);
  });

  it('runs one computation at a time and answers busy when the queue is full', async () => {
    const images = [await png(60, 60, []), await png(60, 60, [[1, 1, 2, 2]]), await png(60, 60, [[9, 9, 2, 2]])];
    const [a, b, c] = images.map(sha) as [string, string, string];
    const { blobs } = store(images);
    const inner = sharpImages();
    let running = 0;
    let most = 0;
    const counted: Rasters = {
      size: inner.size,
      raster: async (bytes, crop, to) => {
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        const result = await inner.raster(bytes, crop, to);
        running--;
        return result;
      },
    };
    const service = regionService({ blobs, rasters: counted, queue: 2 });
    const first = service.compare(a, b);
    const same = service.compare(a, b);
    const second = service.compare(a, c);
    expect(await service.compare(b, c)).toBeUndefined();
    expect(await same).toBe(await first);
    expect((await second)?.outcome).toBe('compared');
    expect(most).toBe(1);
    expect((await service.compare(b, c))?.outcome).toBe('compared');
  });

  it('times a 1440 × 900 pair', async () => {
    const page: Rect[] = Array.from({ length: 60 }, (_, i) => [
      40 + (i % 6) * 230,
      30 + Math.floor(i / 6) * 85,
      180,
      14,
    ]);
    const before = await png(1440, 900, page);
    const after = await png(1440, 900, [...page.slice(0, 59), [40, 800, 120, 14], [600, 420, 300, 40, 90]]);
    const started = performance.now();
    const { result } = await compare(before, after);
    const elapsed = performance.now() - started;
    console.log(`1440 × 900 regions: ${elapsed.toFixed(0)} ms, ${result.regions.length} regions`);
    expect(result.regions.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(3000);
  });
});

describe('working size', () => {
  it('keeps the aspect within the pixel budget and never enlarges', () => {
    expect(workingSize({ width: 400, height: 300 })).toEqual({ width: 400, height: 300 });
    const tall = workingSize({ width: 1440, height: 16_384 });
    expect(tall.width * tall.height).toBeLessThanOrEqual(1 << 20);
    expect(tall.height / tall.width).toBeCloseTo(16_384 / 1440, 1);
  });

  it('coarsens a noisy mask into at most the allowed boxes', () => {
    const size = { width: 512, height: 512 };
    const mask = new Uint8Array(size.width * size.height);
    for (let i = 0; i < mask.length; i += 37) mask[i] = 1;
    expect(workingRegions(mask, size).length).toBeLessThanOrEqual(20);
  });
});
