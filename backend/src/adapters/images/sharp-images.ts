/* Decoding with sharp (libvips). Every pixel is read, because making the thumbnail reads them,
   and any decoder error refuses the image instead of showing part of it. */
import sharp from 'sharp';
import { limits, thumbnailBox } from '../../domain/limits.js';
import type { Images } from '../../ports/images.js';

// One image at a time, each on one thread: the backend container has one CPU and 512 MB, and
// a PNG decodes on a single thread anyway. No operation cache: every image is seen once.
sharp.cache(false);
sharp.concurrency(1);

export function sharpImages(): Images {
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
  };
}
