/* Writes a small synthetic bundle (two PNG shots and a manifest) for the release smoke push.
   Usage: node --import tsx tools/release/sample-bundle.ts <empty or new folder> <revision label> */
import { createHash } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { png } from '../png.js';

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
