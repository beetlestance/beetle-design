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
