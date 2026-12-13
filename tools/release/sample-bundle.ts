/* Writes a small synthetic bundle (two PNG shots and a manifest) for the release smoke push.
   Usage: node --import tsx tools/release/sample-bundle.ts <empty or new folder> <revision label> */
import { createHash } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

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

/** A valid 8-bit greyscale PNG filled with one shade. */
function png(width: number, height: number, shade: number): Buffer {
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

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** One case on two viewports: a manifest the backend accepts and the files it names. */
function releaseBundle(revision: string): { path: string; bytes: Buffer }[] {
  const desktop = png(32, 20, 90);
  const phone = png(12, 24, 160);
  const shot = (viewport: string, bytes: Buffer, width: number, height: number) => ({
    id: `home-${viewport}`,
    case: 'home',
    variant: '',
    skin: 'default',
    viewport,
    file: `shots/home-${viewport}.png`,
    width,
    height,
    sha256: sha256(bytes),
  });
  const manifest = {
    version: 1,
    product: { name: 'Release Smoke', revision, generatedAt: new Date().toISOString(), generator: 'release smoke' },
    skins: [{ id: 'default', label: 'Default' }],
    viewports: [
      { id: 'desktop', label: 'Desktop', width: 1440 },
      { id: 'phone', label: 'Phone', width: 390 },
    ],
    cases: [
      { id: 'home', section: 'Home', title: 'Home', status: 'captured', expectedViewports: ['desktop', 'phone'] },
    ],
    shots: [shot('desktop', desktop, 32, 20), shot('phone', phone, 12, 24)],
    scans: [{ shot: 'home-desktop', tool: 'axe' }],
    findings: [],
    boards: [],
  };
  return [
    { path: 'manifest.json', bytes: Buffer.from(JSON.stringify(manifest, null, 2)) },
    { path: 'shots/home-desktop.png', bytes: desktop },
    { path: 'shots/home-phone.png', bytes: phone },
  ];
}

async function main(argv: string[]) {
  const [folder, revision] = argv;
  if (!folder || !revision || argv.length !== 2) throw new Error('Usage: sample-bundle.ts <folder> <revision>');
  await mkdir(folder, { recursive: true });
  if ((await readdir(folder)).length) throw new Error(`${folder} is not empty.`);
  await mkdir(join(folder, 'shots'));
  for (const file of releaseBundle(revision)) await writeFile(join(folder, file.path), file.bytes, { flag: 'wx' });
  console.log(`Wrote a two-shot bundle for revision ${revision} to ${folder}.`);
}

await main(process.argv.slice(2));
