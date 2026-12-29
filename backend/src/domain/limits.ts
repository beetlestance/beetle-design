/** Limits the installation enforces on every bundle (viewer plan, Limits). */
export const limits = {
  chunkBytes: 8 * 1024 * 1024,
  /** Whole files in one batch body; the body itself is at most `chunkBytes`. */
  batchFiles: 1000,
  imageBytes: 40 * 1024 * 1024,
  manifestBytes: 16 * 1024 * 1024,
  imageSide: 16_384,
  uploadHours: 24,
} as const;

export const manifestPath = 'manifest.json';

/** Thumbnails fit inside this box, keep their aspect and are never enlarged: 960 px covers a
    desktop shot in the Matrix's three smaller tile sizes on a double-resolution display, and the height
    cap keeps a full-page shot small. */
export const thumbnailBox = { width: 960, height: 4096, quality: 80 } as const;
