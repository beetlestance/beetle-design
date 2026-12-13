/* Writes the acceptance bundle for the Matrix measurement: 20,000 shots (2,500 cases in 25
   sections, two skins, four viewports), every PNG small and different, half of them scanned,
   one finding in every 20th shot. Byte-for-byte deterministic, so pushing it again sends nothing.
   Usage: node --import tsx tools/acceptance/matrix-bundle.ts <empty or new folder> */
import { createHash } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { png } from '../png.js';

export const PRODUCT = 'Acceptance Matrix';
const SECTIONS = 25;
const CASES_PER_SECTION = 100;
const SKINS = ['light', 'dark'];
const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', width: 1440, w: 72, h: 45 },
  { id: 'laptop', label: 'Laptop', width: 1280, w: 64, h: 40 },
  { id: 'tablet', label: 'Tablet', width: 768, w: 39, h: 52 },
  { id: 'phone', label: 'Phone', width: 390, w: 20, h: 42 },
];

/** Grey by skin, with the shot's number written in the first pixels as 16 black and white bits,
    so no two images share a hash (thumbnails are fetched and cached per hash, as real shots are). */
function shotImage(n: number, skin: number, w: number, h: number): Buffer {
  const base = skin === 0 ? 225 : 45;
  return png(w, h, (x, y) => {
    const bit = y * w + x;
    if (bit >= 16) return (x + y) % 9 === 0 ? 128 : base;
    return (n >> bit) & 1 ? 255 : 0;
  });
}

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const caseId = (c: number) => `case-${String(c).padStart(4, '0')}`;

interface Shot {
  id: string;
  case: string;
  variant: string;
  skin: string;
  viewport: string;
  file: string;
  width: number;
  height: number;
  sha256: string;
}

function shotsOf(c: number, files: Map<string, Buffer>): Shot[] {
  return SKINS.flatMap((skin, s) =>
    VIEWPORTS.map((v, i) => {
      const n = (c * SKINS.length + s) * VIEWPORTS.length + i;
      const bytes = shotImage(n, s, v.w, v.h);
      const file = `shots/${skin}/${caseId(c)}-${v.id}.png`;
      files.set(file, bytes);
      const id = `${caseId(c)}-${skin}-${v.id}`;
      return {
        id,
        case: caseId(c),
        variant: '',
        skin,
        viewport: v.id,
        file,
        width: v.w,
        height: v.h,
        sha256: sha256(bytes),
      };
    }),
  );
}

/** The manifest and every file it names. */
export function matrixBundle(): { manifest: object; files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>();
  const total = SECTIONS * CASES_PER_SECTION;
  const cases = Array.from({ length: total }, (_, c) => ({
    id: caseId(c),
    section: `Section ${String(Math.floor(c / CASES_PER_SECTION) + 1).padStart(2, '0')}`,
    title: `Case ${c + 1}`,
    status: 'captured',
    expectedViewports: VIEWPORTS.map((v) => v.id),
  }));
  const shots = cases.flatMap((_, c) => shotsOf(c, files));
  const manifest = {
    version: 1,
    product: { name: PRODUCT, revision: 'acceptance-1', generatedAt: '2026-12-13T00:00:00Z', generator: 'acceptance' },
    skins: SKINS.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) })),
    viewports: VIEWPORTS.map(({ id, label, width }) => ({ id, label, width })),
    cases,
    shots,
    scans: shots.filter((_, i) => i % 2 === 0).map((s) => ({ shot: s.id, tool: 'axe' })),
    findings: shots
      .filter((_, i) => i % 20 === 0)
      .map((s) => ({
        shot: s.id,
        tool: 'axe',
        rule: 'color-contrast',
        impact: 'serious',
        message: 'Synthetic finding.',
      })),
    boards: [],
  };
  return { manifest, files };
}

async function main(argv: string[]) {
  const [folder] = argv;
  if (!folder || argv.length !== 1) throw new Error('Usage: matrix-bundle.ts <folder>');
  await mkdir(folder, { recursive: true });
  if ((await readdir(folder)).length) throw new Error(`${folder} is not empty.`);
  const { manifest, files } = matrixBundle();
  for (const skin of SKINS) await mkdir(join(folder, 'shots', skin), { recursive: true });
  await writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest), { flag: 'wx' });
  for (const [path, bytes] of files) await writeFile(join(folder, path), bytes, { flag: 'wx' });
  console.log(`Wrote ${files.size.toLocaleString('en')} shots of ${PRODUCT} to ${folder}.`);
}

if (process.argv[1]?.endsWith('matrix-bundle.ts')) await main(process.argv.slice(2));
