/* A tiny RGB raster for the sample bundle: rectangles, rounded boxes with smooth edges, a 5 × 7
   pixel font (capitals, digits, a few marks) and a PNG encoder. Same input, same bytes. */
import { deflateSync } from 'node:zlib';

export type Rgb = readonly [number, number, number];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rows of a 5 × 7 glyph, five bits each, the left column first. Lower case draws as capitals. */
const glyphs: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 17, 25, 21, 19, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  '-': [0, 0, 0, 31, 0, 0, 0],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 2, 4, 0, 4],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '@': [14, 17, 23, 21, 23, 16, 15],
  '+': [0, 4, 4, 31, 4, 4, 0],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '<': [2, 4, 8, 16, 8, 4, 2],
  '>': [8, 4, 2, 1, 2, 4, 8],
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export class Canvas {
  readonly data: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    background: Rgb,
  ) {
    this.data = new Uint8Array(width * height * 3);
    this.rect({ x: 0, y: 0, w: width, h: height }, background);
  }

  private blend(x: number, y: number, color: Rgb, alpha: number) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const i = (y * this.width + x) * 3;
    for (let c = 0; c < 3; c++)
      this.data[i + c] = Math.round((this.data[i + c] as number) * (1 - alpha) + (color[c] as number) * alpha);
  }

  rect({ x, y, w, h }: Box, color: Rgb, alpha = 1) {
    for (let j = Math.max(0, y); j < Math.min(this.height, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.width, x + w); i++) this.blend(i, j, color, alpha);
  }

  /** A box with corners of radius r, edges smoothed by pixel coverage. */
  round(box: Box, r: number, color: Rgb) {
    if (r <= 0) return this.rect(box, color);
    const { x, y, w, h } = box;
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const dx = Math.max(x + r - (i + 0.5), 0, i + 0.5 - (x + w - r));
        const dy = Math.max(y + r - (j + 0.5), 0, j + 0.5 - (y + h - r));
        this.blend(i, j, color, clamp(r - Math.hypot(dx, dy) + 0.5));
      }
  }

  circle(cx: number, cy: number, r: number, color: Rgb) {
    this.round({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, r, color);
  }

  /** A box drawn as a border of `line` around a `fill`. */
  outline(box: Box, r: number, colors: { line: Rgb; fill: Rgb }) {
    const { x, y, w, h } = box;
    this.round(box, r, colors.line);
    this.round({ x: x + 1, y: y + 1, w: w - 2, h: h - 2 }, Math.max(0, r - 1), colors.fill);
  }

  /** Writes text in the pixel font, `scale` device pixels per font pixel; returns its width. */
  text(x: number, y: number, text: string, scale: number, color: Rgb): number {
    let left = x;
    for (const char of text.toUpperCase()) {
      const rows = glyphs[char] ?? glyphs['?'];
      rows?.forEach((bits, row) => {
        for (let col = 0; col < 5; col++)
          if (bits & (16 >> col)) this.rect({ x: left + col * scale, y: y + row * scale, w: scale, h: scale }, color);
      });
      left += 6 * scale;
    }
    return left - x - scale;
  }

  /** Placeholder lines of body copy: one rounded bar per width. */
  lines(x: number, y: number, widths: readonly number[], color: Rgb, step = 18) {
    widths.forEach((w, n) => this.round({ x, y: y + n * step, w, h: 8 }, 4, color));
  }

  png(): Buffer {
    const stride = this.width * 3;
    const rows = Buffer.alloc((stride + 1) * this.height);
    for (let y = 0; y < this.height; y++)
      rows.set(this.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr.set([8, 2, 0, 0, 0], 8);
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return Buffer.concat([
      signature,
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(rows, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

export const textWidth = (text: string, scale: number) => text.length * 6 * scale - scale;

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (crcTable[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
