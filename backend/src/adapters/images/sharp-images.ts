/* Decoding with sharp (libvips). Every pixel is read, because making the thumbnail reads them,
   and any decoder error refuses the image instead of showing part of it. */
import sharp from 'sharp';
import { limits, thumbnailBox } from '../../domain/limits.js';
import type { Images, Rasters, RasterResult } from '../../ports/images.js';

// One image at a time, each on one thread: the backend container has one CPU and 512 MB, and
// a PNG decodes on a single thread anyway. No operation cache: every image is seen once.
sharp.cache(false);
sharp.concurrency(1);

/** A comparison that takes longer than this is abandoned with a reason. */
export const rasterSeconds = 20;

const pixelLimit = limits.imageSide * limits.imageSide;

async function size(bytes: Uint8Array) {
  try {
    // Header only: no pixel is decoded, so the size is reported even past the limit, for the caller to refuse.
    const meta = await sharp(bytes, { failOn: 'error', limitInputPixels: false }).metadata();
    return meta.format === 'png' ? { width: meta.width, height: meta.height } : undefined;
  } catch {
    return undefined;
  }
}

/** Decodes every pixel (failOn: error), keeps the top-left crop and scales it with one factor per axis. */
async function raster(
  bytes: Uint8Array,
  crop: { width: number; height: number },
  to: { width: number; height: number },
): Promise<RasterResult> {
  try {
    const { data, info } = await sharp(bytes, { failOn: 'error', limitInputPixels: pixelLimit, sequentialRead: true })
      .extract({ left: 0, top: 0, width: crop.width, height: crop.height })
      .resize({ width: to.width, height: to.height, fit: 'fill' })
      .toColourspace('srgb')
      .ensureAlpha()
      .raw()
      .timeout({ seconds: rasterSeconds })
      .toBuffer({ resolveWithObject: true });
    if (info.width !== to.width || info.height !== to.height || info.channels !== 4)
      return { ok: false, reason: 'undecodable', message: 'The image did not decode to the expected size.' };
    return { ok: true, pixels: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
  } catch (failure) {
    const timedOut = failure instanceof Error && /timeout/i.test(failure.message);
    return timedOut
      ? { ok: false, reason: 'timeout', message: `Reading the image took over ${rasterSeconds} s.` }
      : { ok: false, reason: 'undecodable', message: 'The image could not be decoded.' };
  }
}

export function sharpImages(): Images & Rasters {
  return {
    async decode(bytes) {
      const input = () =>
        sharp(bytes, { failOn: 'error', limitInputPixels: limits.imageSide * limits.imageSide, sequentialRead: true });
      const meta = await input().metadata();
      if (meta.format !== 'png') throw new Error(`it is ${meta.format ?? 'not an image'}, not a PNG`);
      const { data, info } = await input()
        .resize({ width: thumbnailBox.width, height: thumbnailBox.height, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: thumbnailBox.quality })
        .toBuffer({ resolveWithObject: true });
      return {
        width: meta.width,
        height: meta.height,
        thumbnail: { bytes: data, width: info.width, height: info.height },
      };
    },
    size,
    raster,
  };
}
