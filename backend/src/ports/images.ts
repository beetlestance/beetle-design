/** Image decoding, implemented with sharp (libvips). */
export interface Thumbnail {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export interface Decoded {
  width: number;
  height: number;
  thumbnail: Thumbnail;
}

export interface Images {
  /** Decodes every pixel of a PNG and makes its thumbnail. Throws with the decoder's reason if
      the bytes are not a PNG, are damaged or exceed the pixel limit. */
  decode(bytes: Uint8Array): Promise<Decoded>;
}

/** Pixels for comparison, as RGBA rows; `ok: false` says why none could be read. */
export type RasterResult =
  { ok: true; pixels: Uint8Array } | { ok: false; reason: 'undecodable' | 'timeout'; message: string };

/** Reads image pixels for comparison, implemented with sharp (libvips). */
export interface Rasters {
  /** The PNG's size from its header, without decoding pixels; undefined when it is not a readable PNG. */
  size(bytes: Uint8Array): Promise<{ width: number; height: number } | undefined>;
  /** Decodes the PNG, keeps its top-left `crop` and scales that to exactly `to`. */
  raster(
    bytes: Uint8Array,
    crop: { width: number; height: number },
    to: { width: number; height: number },
  ): Promise<RasterResult>;
}
