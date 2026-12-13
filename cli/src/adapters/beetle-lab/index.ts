/* The `beetle-lab` adapter: builds a bundle from Beetle Lab's screenshot suite (web/visual):
   baselines/<skin>/…/<case>-<viewport>.png, the CASES*.md lists, accessibility results and,
   optionally, a folder of Penpot board exports. */
import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { checkBundleManifest, type BundleManifest } from '@beetle-design/contracts';
import { sha256File } from '../../hash.js';
import { pngSize, type LocalBundle, type LocalFile } from '../../local-bundle.js';
import { boardCandidates } from './boards.js';
import { parseCases, type CaseLine } from './cases.js';
import { readScans } from './scans.js';

export interface BeetleLabOptions {
  boards?: string;
  revision?: string;
  generator: string;
}

type Shot = BundleManifest['shots'][number];
const widths: Record<string, number> = { desktop: 1440, phone: 390, tablet: 834, ultrawide: 2560 };
const n = (count: number, one: string) => `${count.toLocaleString('en')} ${one}${count === 1 ? '' : 's'}`;
const title = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])),
  );
  return nested.flat().sort();
}

async function revisionOf(folder: string, given?: string): Promise<string> {
  if (given) return given;
  try {
    const run = (args: string[]) => promisify(execFile)('git', ['-C', folder, ...args]).then((r) => r.stdout.trim());
    const [head, dirty] = await Promise.all([
      run(['rev-parse', '--short', 'HEAD']),
      run(['status', '--porcelain', '--', '.']),
    ]);
    return dirty ? `${head}-dirty` : head;
  } catch {
    return 'local';
  }
}

async function readShots(folder: string) {
  const root = join(folder, 'baselines');
  const skins = (await readdir(root, { withFileTypes: true }).catch(() => []))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  if (!skins.length) throw new Error(`${root} has no skin folders; is ${folder} Beetle Lab's web/visual?`);
  const shots: Shot[] = [];
  const files: LocalFile[] = [];
  const skipped: string[] = [];
  let newest = 0;
  for (const file of (await walk(root)).filter((f) => f.endsWith('.png'))) {
    const rel = relative(root, file).split(sep).join('/');
    const name =
      rel
        .split('/')
        .pop()
        ?.replace(/\.png$/, '') ?? '';
    const match = /^(.+)-(desktop|phone|tablet|ultrawide)$/.exec(name);
    if (!match) {
      skipped.push(rel);
      continue;
    }
    const [{ width, height }, sha256, info] = await Promise.all([pngSize(file), sha256File(file), stat(file)]);
    const skin = rel.split('/')[0] as string;
    const path = `shots/${rel}`;
    shots.push({
      id: `${skin}:${name}`,
      case: match[1] as string,
      variant: '',
      skin,
      viewport: match[2] as string,
      file: path,
      width,
      height,
      sha256,
    });
    files.push({ path, size: info.size, source: { file }, sha256 });
    newest = Math.max(newest, info.mtimeMs);
  }
  return { skins, shots, files, skipped, newest };
}

async function readCases(folder: string): Promise<{ cases: CaseLine[]; newest: number }> {
  const lists = (await readdir(folder)).filter((n) => /^CASES.*\.md$/.test(n)).sort();
  if (!lists.length) throw new Error(`${folder} has no CASES*.md case list.`);
  const texts = await Promise.all(lists.map((n) => readFile(join(folder, n), 'utf8')));
  const times = await Promise.all(lists.map((n) => stat(join(folder, n)).then((i) => i.mtimeMs)));
  return { cases: texts.flatMap(parseCases), newest: Math.max(...times) };
}

async function matchBoards(dir: string, cases: CaseLine[], shots: Shot[]) {
  const available = new Set(await readdir(dir));
  const byId = new Map(cases.map((c) => [c.id, c]));
  const boards: BundleManifest['boards'] = [];
  const files = new Map<string, LocalFile>();
  for (const key of new Set(shots.map((s) => `${s.case}\u0000${s.viewport}`))) {
    const [caseId, viewport] = key.split('\u0000') as [string, string];
    const name = boardCandidates(byId.get(caseId)?.board ?? '', caseId, viewport).find((n) => available.has(n));
    if (!name) continue;
    const path = `boards/${name}`;
    boards.push({ case: caseId, viewport, file: path });
    if (!files.has(path))
      files.set(path, { path, size: (await stat(join(dir, name))).size, source: { file: join(dir, name) } });
  }
  return { boards, files: [...files.values()], cases: new Set(boards.map((b) => b.case)).size };
}

function caseEntries(listed: CaseLine[], unlisted: string[]): BundleManifest['cases'] {
  return [
    ...listed.map((c) => ({
      id: c.id,
      section: c.section,
      title: c.board || title(c.id),
      status: c.status,
      expectedViewports: c.viewports,
      ...(c.board ? { board: c.board } : {}),
      ...(c.note ? { note: c.note } : {}),
    })),
    ...unlisted.map((id) => ({
      id,
      section: 'Unlisted',
      title: title(id),
      status: 'unlisted' as const,
      expectedViewports: [],
    })),
  ];
}

interface Report {
  listed: CaseLine[];
  unlisted: string[];
  scans: { scans: unknown[]; files: number; unmatched: number };
  boards: { cases: number; files: unknown[] } | undefined;
  skipped: string[];
}

function notesFor({ listed, unlisted, scans, boards, skipped }: Report): string[] {
  const known = listed.filter((c) => c.status === 'known-issue').length;
  const names = unlisted.length ? `: ${unlisted.join(', ')}` : '';
  const one = scans.unmatched === 1;
  const left = scans.unmatched
    ? `; ${n(scans.unmatched, 'result')} ${one ? 'names' : 'name'} no baseline and ${one ? 'was' : 'were'} left out`
    : '';
  return [
    `${n(listed.length, 'listed case')} (${n(known, 'known issue')}), ${n(unlisted.length, 'captured case')} not listed${names}.`,
    `${n(scans.scans.length, 'scanned shot')} from ${n(scans.files, 'result file')}${left}.`,
    boards
      ? `Boards matched for ${n(boards.cases, 'case')} (${n(boards.files.length, 'board file')}).`
      : 'No board folder given (--boards); no boards included.',
    ...(skipped.length ? [`Skipped ${n(skipped.length, 'PNG')} without a viewport suffix, first ${skipped[0]}.`] : []),
  ];
}

export async function readBeetleLab(folder: string, options: BeetleLabOptions): Promise<LocalBundle> {
  // Shots first: a folder that is not a suite at all should say so, not that it lacks a case list.
  const found = await readShots(folder);
  const [caseLists, revision] = await Promise.all([readCases(folder), revisionOf(folder, options.revision)]);
  const listed = caseLists.cases;
  const listedIds = new Set(listed.map((c) => c.id));
  const unlisted = [...new Set(found.shots.map((s) => s.case).filter((id) => !listedIds.has(id)))].sort();
  const scans = await readScans(folder, new Set(found.shots.map((s) => s.id)));
  const boards = options.boards ? await matchBoards(options.boards, listed, found.shots) : undefined;
  const viewports = [...new Set([...found.shots.map((s) => s.viewport), ...listed.flatMap((c) => c.viewports)])].sort();
  // generatedAt is the newest input, not the clock: pushing unchanged inputs again changes nothing.
  const generatedAt = new Date(Math.max(found.newest, caseLists.newest)).toISOString();
  const checked = checkBundleManifest({
    version: 1,
    product: { name: 'Beetle Lab', revision, generatedAt, generator: options.generator },
    skins: found.skins.map((id) => ({ id, label: title(id) })),
    viewports: viewports.map((id) => ({ id, label: title(id), width: widths[id] ?? 1440 })),
    cases: caseEntries(listed, unlisted),
    shots: found.shots,
    scans: scans.scans,
    findings: scans.findings,
    boards: boards?.boards ?? [],
  });
  if (!checked.ok)
    throw new Error(
      `The adapter built a manifest that breaks the schema:\n  ${checked.errors.slice(0, 10).join('\n  ')}`,
    );
  const bytes = Buffer.from(JSON.stringify(checked.value), 'utf8');
  return {
    manifest: checked.value,
    files: [{ path: 'manifest.json', size: bytes.length, source: { bytes } }, ...found.files, ...(boards?.files ?? [])],
    notes: notesFor({ listed, unlisted, scans, boards, skipped: found.skipped }),
  };
}
