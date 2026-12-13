/** Limits the installation enforces on every bundle (viewer plan, Limits). */
export const limits = {
  chunkBytes: 8 * 1024 * 1024,
  imageBytes: 40 * 1024 * 1024,
  manifestBytes: 16 * 1024 * 1024,
  imageSide: 16_384,
  uploadHours: 24,
} as const;

export const manifestPath = 'manifest.json';
