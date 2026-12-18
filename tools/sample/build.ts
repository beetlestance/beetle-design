/* Writes the sample project that ships in the backend image (backend/sample): six cases of a
   made-up task app on two skins and two viewports, with two boards, a contrast finding, a
   known issue, an expected shot that is missing, a case not written yet, an unlisted case and
   shots that were not scanned, so every state of the viewer has something to show.
   Deterministic: the same script writes the same bytes.
   `--next` writes the sample's second revision instead, for comparing two revisions in the
   browser checks (install-next.sh): two inbox tasks edited in the light skin (changed), Task
   detail's dark phone shot added and Settings' dark phone shot removed.
   Usage: node --import tsx tools/sample/build.ts [folder, default backend/sample] [--next] */
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Canvas } from './canvas.js';
import type { Skin, Viewport } from './chrome.js';
import { inbox, inboxTip, paleTagBox, settings, signIn, taskDetail, type Draw } from './screens.js';

interface CaseSpec {
  id: string;
  section: string;
  title: string;
  status: 'captured' | 'known-issue' | 'not-written' | 'unlisted';
  board?: string;
  note?: string;
  expectedViewports: Viewport[];
  draw?: (d: Draw) => Canvas;
  /** Captured skin/viewport pairs; every expected pair when left out, none without `draw`. */
  shots?: [Skin, Viewport][];
  /** The captured pairs in the second revision, when they differ. */
  nextShots?: [Skin, Viewport][];
  scanned: boolean;
}

const skins: Skin[] = ['light', 'dark'];
const both: Viewport[] = ['desktop', 'phone'];

const cases: CaseSpec[] = [
  {
    id: 'sign-in',
    section: 'Account',
    title: 'Sign in',
    status: 'captured',
    board: 'Sign in',
    expectedViewports: both,
    draw: signIn,
    scanned: true,
  },
  {
    id: 'inbox',
    section: 'Tasks',
    title: 'Inbox',
    status: 'captured',
    board: 'Inbox',
    expectedViewports: both,
    draw: inbox,
    scanned: true,
  },
  {
    id: 'task-detail',
    section: 'Tasks',
    title: 'Task detail',
    status: 'captured',
    expectedViewports: both,
    draw: taskDetail,
    shots: [
      ['light', 'desktop'],
      ['light', 'phone'],
      ['dark', 'desktop'],
    ],
    nextShots: [
      ['light', 'desktop'],
      ['light', 'phone'],
      ['dark', 'desktop'],
      ['dark', 'phone'],
    ],
    scanned: true,
  },
  {
    id: 'empty-inbox',
    section: 'Tasks',
    title: 'Inbox with no tasks',
    status: 'not-written',
    note: 'Not captured yet.',
    expectedViewports: both,
    scanned: false,
  },
  {
    id: 'inbox-tip',
    section: 'Tasks',
    title: 'First-visit tip',
    status: 'unlisted',
    expectedViewports: [],
    draw: inboxTip,
    shots: [['light', 'desktop']],
    scanned: false,
  },
  {
    id: 'settings',
    section: 'Settings',
    title: 'Settings',
    status: 'known-issue',
    note: 'On phones the reminder label runs under its switch.',
    expectedViewports: both,
    draw: settings,
    nextShots: [
      ['light', 'desktop'],
      ['light', 'phone'],
      ['dark', 'desktop'],
    ],
    scanned: false,
  },
];

const boards: { case: string; viewport: Viewport; draw: (d: Draw) => Canvas }[] = [
  { case: 'sign-in', viewport: 'desktop', draw: signIn },
  { case: 'inbox', viewport: 'phone', draw: inbox },
];

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function pairsOf(spec: CaseSpec, next: boolean): [Skin, Viewport][] {
  if (!spec.draw) return [];
  const listed = next ? (spec.nextShots ?? spec.shots) : spec.shots;
  return listed ?? skins.flatMap((skin) => spec.expectedViewports.map((v): [Skin, Viewport] => [skin, v]));
}

function caseEntry({ id, section, title, status, board, note, expectedViewports }: CaseSpec) {
  return { id, section, title, status, expectedViewports, ...(board ? { board } : {}), ...(note ? { note } : {}) };
}

function finding(viewport: Viewport) {
  return {
    shot: `inbox-light-${viewport}`,
    tool: 'axe',
    rule: 'color-contrast',
    impact: 'serious' as const,
    message: 'The "Later" tag is too pale against its pill; small text needs a contrast ratio of at least 4.5:1.',
    selector: '.task-row:nth-child(3) .tag',
    box: paleTagBox[viewport],
  };
}

function sampleBundle(next: boolean): { path: string; bytes: Buffer }[] {
  const files: { path: string; bytes: Buffer }[] = [];
  const shots = cases.flatMap((spec) =>
    pairsOf(spec, next).map(([skin, viewport]) => {
      const canvas = (spec.draw as (d: Draw) => Canvas)({ skin, viewport, ...(next && { next }) });
      const file = `shots/${skin}/${spec.id}-${viewport}.png`;
      const bytes = canvas.png();
      files.push({ path: file, bytes });
      const id = `${spec.id}-${skin}-${viewport}`;
      return {
        id,
        case: spec.id,
        variant: '',
        skin,
        viewport,
        file,
        width: canvas.width,
        height: canvas.height,
        sha256: sha256(bytes),
      };
    }),
  );
  const boardEntries = boards.map((b) => {
    const file = `boards/${b.case}-${b.viewport}.png`;
    files.push({ path: file, bytes: b.draw({ skin: 'light', viewport: b.viewport, board: true }).png() });
    return { case: b.case, viewport: b.viewport, file };
  });
  const scanned = new Set(cases.filter((c) => c.scanned).map((c) => c.id));
  const manifest = {
    version: 1,
    product: {
      name: 'Sample: Mossy',
      revision: next ? 'sample-2' : 'sample-1',
      generatedAt: next ? '2026-12-15T09:00:00Z' : '2026-12-13T09:00:00Z',
      generator: 'beetle-design sample',
    },
    skins: [
      { id: 'light', label: 'Light' },
      { id: 'dark', label: 'Dark' },
    ],
    viewports: [
      { id: 'desktop', label: 'Desktop', width: 1280 },
      { id: 'phone', label: 'Phone', width: 390 },
    ],
    caseList: true,
    cases: cases.map(caseEntry),
    shots,
    scans: shots.filter((s) => scanned.has(s.case)).map((s) => ({ shot: s.id, tool: 'axe' })),
    findings: [finding('desktop'), finding('phone')],
    boards: boardEntries,
  };
  return [{ path: 'manifest.json', bytes: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) }, ...files];
}

async function main(folder: string, next: boolean) {
  for (const owned of ['manifest.json', 'shots', 'boards'])
    await rm(join(folder, owned), { recursive: true, force: true });
  const files = sampleBundle(next);
  for (const file of files) {
    await mkdir(dirname(join(folder, file.path)), { recursive: true });
    await writeFile(join(folder, file.path), file.bytes);
  }
  const bytes = files.reduce((sum, f) => sum + f.bytes.length, 0);
  console.log(`Wrote ${files.length} files, ${bytes} bytes, to ${folder}.`);
}

const args = process.argv.slice(2);
const next = args.includes('--next');
const [folder] = args.filter((a) => a !== '--next');
if (next && !folder) throw new Error('Usage: build.ts <folder> --next (never over backend/sample)');
await main(folder ?? 'backend/sample', next);
