/* Synthetic bundles for tests: real PNG files and a manifest that names them. */
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Buffer) => {
  let c = 0xffffffff;
  for (const byte of bytes) c = (crcTable[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** A valid greyscale PNG; `shade` makes otherwise equal images differ. */
export function png(width: number, height: number, shade = 0): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 0, 0, 0, 0], 8);
  const rows = Buffer.alloc((width + 1) * height, shade);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export interface FixtureFile {
  path: string;
  bytes: Buffer;
}

/** Two cases on one skin and two viewports; one expected shot is missing; one shot scanned. */
export function sampleBundle(revision = 'r1', shade = 0): { manifest: Record<string, unknown>; files: FixtureFile[] } {
  const images: FixtureFile[] = [
    { path: 'shots/home-desktop.png', bytes: png(16, 10, shade) },
    { path: 'shots/home-phone.png', bytes: png(8, 12, shade) },
    { path: 'shots/settings-desktop.png', bytes: png(16, 10, shade + 1) },
    { path: 'boards/home-desktop.png', bytes: png(16, 10, 200) },
  ];
  const shot = (id: string, kase: string, viewport: string, file: FixtureFile, size: [number, number]) => ({
    id,
    case: kase,
    variant: '',
    skin: 'scarab',
    viewport,
    file: file.path,
    width: size[0],
    height: size[1],
    sha256: sha256(file.bytes),
  });
  const [a, b, c, board] = images as [FixtureFile, FixtureFile, FixtureFile, FixtureFile];
  const manifest = {
    version: 1,
    product: { name: 'Sample App', revision, generatedAt: '2026-12-13T10:00:00Z', generator: 'fixture' },
    skins: [{ id: 'scarab', label: 'Scarab' }],
    viewports: [
      { id: 'desktop', label: 'Desktop', width: 1440 },
      { id: 'phone', label: 'Phone', width: 390 },
    ],
    cases: [
      { id: 'home', section: 'Home', title: 'Home', status: 'captured', expectedViewports: ['desktop', 'phone'] },
      {
        id: 'settings',
        section: 'Settings',
        title: 'Settings',
        status: 'captured',
        expectedViewports: ['desktop', 'phone'],
      },
    ],
    shots: [
      shot('s1', 'home', 'desktop', a, [16, 10]),
      shot('s2', 'home', 'phone', b, [8, 12]),
      shot('s3', 'settings', 'desktop', c, [16, 10]),
    ],
    scans: [{ shot: 's1', tool: 'axe' }],
    findings: [{ shot: 's1', tool: 'axe', rule: 'color-contrast', impact: 'serious', message: 'Low contrast' }],
    boards: [{ case: 'home', viewport: 'desktop', file: board.path }],
  };
  return { manifest, files: [{ path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest)) }, ...images] };
}
