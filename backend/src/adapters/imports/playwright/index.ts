/* The `playwright` adapter: builds a bundle from a Playwright project's screenshots, read from
   its JSON reporter output or, without one, from its snapshot folders. No scans: every shot
   is "not scanned". */
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBundleManifest, type BundleManifest } from '@beetle-design/contracts';
import { sha256File } from '../hash.js';
import { pngSize, type LocalBundle, type LocalFile } from '../local-bundle.js';
import { plural, testKey, type Capture, type Found } from './capture.js';
import { configName, place, readConfig, type Placement, type PlaywrightConfig } from './config.js';
import { exists, realFolder } from './files.js';
import { idFrom } from './ids.js';
import { isReport, readReport } from './report.js';
import { readSnapshots } from './snapshots.js';

export interface PlaywrightOptions {
  /** The revision label; the server has no Git, so the request names it. */
  revision: string;
  generator: string;
  /** The product name when the folder's config gives none. */
  name: string;
}

type Shot = BundleManifest['shots'][number];
interface CaseInfo {
  id: string;
  key: string;
  section: string;
  title: string;
  viewports: Set<string>;
  failedIn: Set<string>;
}
interface Collected {
  shots: Map<string, { shot: Shot; label: string }>;
  files: LocalFile[];
  cases: Map<string, CaseInfo>;
  viewports: Map<string, { label: string; width: number }>;
  newest: number;
}

const knownWidths: Record<string, number> = { desktop: 1440, phone: 390, tablet: 834, ultrawide: 2560 };
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const title = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/** The JSON report: the configured file, else `results.json`, else the only other JSON file at
    the top (the reporter's `outputFile` may have any name, such as `report.json`). */
async function reportFile(root: string, config: PlaywrightConfig): Promise<string | undefined> {
  if (config.results) return config.results;
  if (await exists(join(root, 'results.json'))) return 'results.json';
  const entries = await readdir(root, { withFileTypes: true });
  const json = entries.filter((e) => e.isFile() && e.name.endsWith('.json') && e.name !== configName);
  const only = json.length === 1 ? json[0]?.name : undefined;
  return only && (await isReport(join(root, only))) ? only : undefined;
}

async function find(root: string, config: PlaywrightConfig): Promise<Found> {
  const file = await reportFile(root, config);
  const results = file ?? 'results.json';
  const found = file ? await readReport(root, file) : await readSnapshots(root, config);
  if (found.captures.length) return found;
  if (found.input === 'snapshot folders' && !found.notes.length)
    throw new Error(`${root} has no ${results} (Playwright's JSON reporter output) and no *-snapshots folders.`);
  throw new Error(
    `No PNG screenshots in ${found.input}. Take them with screenshot: 'on' or testInfo.attach(), or push the snapshot folders.`,
  );
}

function caseOf(collected: Collected, capture: Capture): CaseInfo {
  const id = idFrom(capture.titlePath, 80);
  const key = testKey(capture);
  const known = collected.cases.get(id);
  if (known && known.key !== key)
    throw new Error(
      `"${known.title}" and "${capture.titlePath.join(' › ')}" (${capture.file}) both become case ${id}; rename one.`,
    );
  const info = known ?? {
    id,
    key,
    section: clip(capture.titlePath.length > 1 ? (capture.titlePath[0] as string) : capture.file || 'Tests', 200),
    title: clip(capture.titlePath.join(' › '), 200),
    viewports: new Set<string>(),
    failedIn: new Set<string>(),
  };
  collected.cases.set(id, info);
  return info;
}

async function addShot(collected: Collected, capture: Capture, placement: Placement): Promise<void> {
  const info = caseOf(collected, capture);
  const { skin, viewport, variant } = { ...placement, variant: capture.variant };
  const id = [skin, viewport, info.id, ...(variant ? [variant] : [])].join(':');
  const twice = collected.shots.get(id);
  if (twice)
    throw new Error(
      `${capture.label} and ${twice.label} are the same shot (case ${info.id}, skin ${skin}, viewport ${viewport}); give their projects different viewports or skins in ${configName}, or keep one platform.`,
    );
  const [{ width, height }, sha256, file] = await Promise.all([
    pngSize(capture.source).catch(() => Promise.reject(new Error(`${capture.label} is not a PNG file.`))),
    sha256File(capture.source),
    stat(capture.source),
  ]);
  const path = `shots/${skin}/${viewport}/${info.id}${variant ? `@${variant}` : ''}.png`;
  collected.shots.set(id, {
    shot: { id, case: info.id, variant, skin, viewport, file: path, width, height, sha256 },
    label: capture.label,
  });
  collected.files.push({ path, size: file.size, source: { file: capture.source }, sha256 });
  collected.newest = Math.max(collected.newest, file.mtimeMs);
  const seen = collected.viewports.get(viewport);
  const fallbackWidth = placement.width ?? knownWidths[viewport] ?? width;
  collected.viewports.set(viewport, {
    label: seen?.label ?? placement.label,
    width: Math.max(seen?.width ?? 0, fallbackWidth),
  });
}

async function collect(found: Found, config: PlaywrightConfig): Promise<Collected> {
  const collected: Collected = { shots: new Map(), files: [], cases: new Map(), viewports: new Map(), newest: 0 };
  for (const capture of found.captures) await addShot(collected, capture, place(config, capture.project));
  const byKey = new Map([...collected.cases.values()].map((c) => [c.key, c]));
  for (const run of found.runs) {
    const info = byKey.get(testKey(run));
    if (!info) continue;
    info.viewports.add(place(config, run.project).viewport);
    if (run.failed) info.failedIn.add(run.project || 'the unnamed project');
  }
  return collected;
}

function caseEntries(cases: Iterable<CaseInfo>): BundleManifest['cases'] {
  return [...cases].map((c) => ({
    id: c.id,
    section: c.section,
    title: c.title,
    status: 'captured' as const,
    expectedViewports: [...c.viewports].sort(),
    ...(c.failedIn.size ? { note: clip(`Failed in ${[...c.failedIn].sort().join(', ')}.`, 2000) } : {}),
  }));
}

function notesOf(found: Found, collected: Collected): string[] {
  const failed = [...collected.cases.values()].filter((c) => c.failedIn.size).length;
  return [
    `${plural(collected.cases.size, 'case')} and ${plural(collected.shots.size, 'shot')} from ${found.input}.`,
    ...(failed ? [`${plural(failed, 'case')} failed in at least one project; the case note says where.`] : []),
    ...found.notes,
    'No accessibility scans: every shot counts as not scanned.',
  ];
}

export async function readPlaywright(folder: string, options: PlaywrightOptions): Promise<LocalBundle> {
  const root = await realFolder(folder);
  const config = await readConfig(root);
  const found = await find(root, config);
  const collected = await collect(found, config);
  const { revision } = options;
  const inputTimes = await Promise.all(found.inputs.map((f) => stat(f).then((i) => i.mtimeMs)));
  // generatedAt is the newest input, not the clock: pushing unchanged inputs again changes nothing.
  const generatedAt = new Date(Math.max(collected.newest, ...inputTimes)).toISOString();
  const shots = [...collected.shots.values()].map((s) => s.shot);
  const checked = checkBundleManifest({
    version: 1,
    product: { name: config.product ?? clip(options.name, 120), revision, generatedAt, generator: options.generator },
    skins: [...new Set(shots.map((s) => s.skin))].sort().map((id) => ({ id, label: title(id) })),
    viewports: [...collected.viewports].sort(([a], [b]) => a.localeCompare(b)).map(([id, v]) => ({ id, ...v })),
    // Cases come from the tests that ran, not from a list of what should exist.
    caseList: false,
    cases: caseEntries(collected.cases.values()),
    shots,
    scans: [],
    findings: [],
    boards: [],
  });
  if (!checked.ok)
    throw new Error(
      `The adapter built a manifest that breaks the schema:\n  ${checked.errors.slice(0, 10).join('\n  ')}`,
    );
  const bytes = Buffer.from(JSON.stringify(checked.value), 'utf8');
  return {
    manifest: checked.value,
    files: [{ path: 'manifest.json', size: bytes.length, source: { bytes } }, ...collected.files],
    notes: notesOf(found, collected),
  };
}
