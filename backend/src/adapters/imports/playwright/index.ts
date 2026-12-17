/* The `playwright` adapter: builds a bundle from a Playwright project's screenshots, read from
   its JSON reporter output or, without one, from its snapshot folders. Scans and findings come
   from the axe-core results a test attaches as `accessibility-scan-results`. */
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBundleManifest, type BundleManifest } from '@beetle-design/contracts';
import type { LocalBundle } from '../local-bundle.js';
import { clip, plural, testKey, type Found } from './capture.js';
import { collect, type CaseInfo, type Collected } from './collect.js';
import { configName, readConfig, type PlaywrightConfig } from './config.js';
import { exists, realFolder } from './files.js';
import { isReport, readReport } from './report.js';
import { readSnapshots } from './snapshots.js';

export interface PlaywrightOptions {
  /** The revision label; the server has no Git, so the request names it. */
  revision: string;
  generator: string;
  /** The product name when the folder's config gives none. */
  name: string;
}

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
    `No PNG screenshots in ${found.input}. Attach each screenshot with testInfo.attach() once its comparison passes, or push the snapshot folders.`,
  );
}

/** The skins a case expects when a skin skipped it; left out when it expects every skin. */
function expectedSkins(c: CaseInfo, skins: Iterable<string>) {
  if (!c.skippedSkins?.size) return {};
  const skipped = c.skippedSkins;
  const all = [...skins];
  const expected = all.filter((skin) => !skipped.has(skin)).sort();
  return expected.length < all.length ? { expectedSkins: expected } : {};
}

function caseEntries(cases: Iterable<CaseInfo>, skins: Iterable<string>): BundleManifest['cases'] {
  return [...cases].map((c) => ({
    id: c.id,
    section: c.section,
    title: c.title,
    // A test.fixme expects nothing; its reason is the note ("Not captured: <reason>").
    status: c.fixme ? ('known-issue' as const) : ('captured' as const),
    expectedViewports: [...c.viewports].sort(),
    ...expectedSkins(c, skins),
    ...(c.fixme ? { note: c.fixme } : {}),
  }));
}

function scanNote(collected: Collected): string {
  if (!collected.scans.length) return 'No accessibility scans: every shot counts as not scanned.';
  const boxed = collected.findings.filter((f) => f.box).length;
  return `${plural(collected.scans.length, 'shot')} of ${collected.shots.length.toLocaleString('en')} scanned: ${plural(collected.findings.length, 'finding')}, ${boxed.toLocaleString('en')} outlined on the screenshot.`;
}

function notesOf(found: Found, collected: Collected): string[] {
  const failed = new Set(found.runs.filter((r) => r.failed).map(testKey)).size;
  const changed = collected.shots.filter((s) => s.evidence).length;
  const fixme = [...collected.cases.values()].filter((c) => c.fixme).length;
  const captured = new Set(found.captures.map(testKey));
  const partial = new Set(found.fixmes.map(testKey).filter((k) => captured.has(k))).size;
  return [
    `${plural(collected.cases.size, 'case')} and ${plural(collected.shots.length, 'shot')} from ${found.input}.`,
    ...(failed ? [`${plural(failed, 'test')} failed in at least one project.`] : []),
    ...(changed
      ? [
          `${plural(changed, 'screenshot comparison')} failed: the expected image is the shot, this run's images its evidence.`,
        ]
      : []),
    ...(fixme ? [`${plural(fixme, 'case')} marked test.fixme: not captured, nothing expected.`] : []),
    ...(partial
      ? [`${plural(partial, 'test')} marked test.fixme in some projects only; those projects show it as not captured.`]
      : []),
    ...found.notes,
    scanNote(collected),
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
  const { shots } = collected;
  const checked = checkBundleManifest({
    version: 1,
    product: { name: config.product ?? clip(options.name, 120), revision, generatedAt, generator: options.generator },
    skins: [...collected.skins].sort(([a], [b]) => a.localeCompare(b)).map(([id, label]) => ({ id, label })),
    viewports: [...collected.viewports.values()].sort((a, b) => a.width - b.width || a.id.localeCompare(b.id)),
    // Cases come from the tests that ran, not from a list of what should exist.
    caseList: false,
    cases: caseEntries(collected.cases.values(), [...collected.skins.keys()]),
    shots,
    scans: collected.scans,
    findings: collected.findings,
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
