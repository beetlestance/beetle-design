/* Cases, shots, scans and findings from what a Playwright input found. A case is a test; its skin
   is the project; its viewport is the screenshot's width; several screenshots of one test at one
   width are variants, named by their attachments. */
import { stat } from 'node:fs/promises';
import type { BundleManifest } from '@beetle-design/contracts';
import { sha256File } from '../hash.js';
import { pngSize, type LocalFile } from '../local-bundle.js';
import { clip, testKey, type Capture, type Found, type TestRef } from './capture.js';
import { configName, place, viewportOf, type PlaywrightConfig } from './config.js';
import { findingsOf } from './findings.js';
import { idFrom } from './ids.js';

type Shot = BundleManifest['shots'][number];
type Finding = BundleManifest['findings'][number];
type Viewport = BundleManifest['viewports'][number];

export interface CaseInfo {
  id: string;
  key: string;
  section: string;
  title: string;
  viewports: Set<string>;
  fixme?: string;
  /** Skins whose every project skipped the test: it expects nothing there. */
  skippedSkins?: Set<string>;
}

export interface Collected {
  cases: Map<string, CaseInfo>;
  shots: Shot[];
  files: LocalFile[];
  skins: Map<string, string>;
  viewports: Map<string, Viewport>;
  scans: BundleManifest['scans'];
  findings: Finding[];
  newest: number;
}

interface Measured {
  capture: Capture;
  info: CaseInfo;
  skin: string;
  viewport: Viewport;
  width: number;
  height: number;
}

const maxFindings = 100_000;

function caseOf(cases: Map<string, CaseInfo>, test: TestRef): CaseInfo {
  const id = idFrom(test.titlePath, 80);
  const key = testKey(test);
  const known = cases.get(id);
  if (known && known.key !== key)
    throw new Error(
      `"${known.title}" and "${test.titlePath.join(' › ')}" (${test.file}) both become case ${id}; rename one.`,
    );
  const info = known ?? {
    id,
    key,
    section: clip(test.titlePath.length > 1 ? (test.titlePath[0] as string) : test.file || 'Tests', 200),
    title: clip(test.titlePath.join(' › '), 200),
    viewports: new Set<string>(),
  };
  cases.set(id, info);
  return info;
}

async function measure(collected: Collected, capture: Capture, config: PlaywrightConfig): Promise<Measured> {
  const { width, height } = await pngSize(capture.source).catch(() =>
    Promise.reject(new Error(`${capture.label} is not a PNG file.`)),
  );
  const placement = place(config, capture.project);
  const viewport = placement.viewport
    ? { ...placement.viewport, width: placement.viewport.width ?? width }
    : viewportOf(config, width);
  const seen = collected.viewports.get(viewport.id);
  collected.viewports.set(viewport.id, { ...viewport, width: Math.max(seen?.width ?? 0, viewport.width) });
  collected.skins.set(placement.skin, collected.skins.get(placement.skin) ?? placement.skinLabel);
  const info = caseOf(collected.cases, capture);
  info.viewports.add(viewport.id);
  return { capture, info, skin: placement.skin, viewport, width, height };
}

/** Attachment names are variants only where a test has several screenshots at one width. */
function variantsOf(measured: readonly Measured[]): (m: Measured) => string {
  const names = new Map<string, Set<string>>();
  for (const m of measured) {
    const key = `${m.info.id}\u0000${m.viewport.id}`;
    names.set(key, (names.get(key) ?? new Set()).add(m.capture.name));
  }
  return (m) =>
    (names.get(`${m.info.id}\u0000${m.viewport.id}`)?.size ?? 0) > 1
      ? idFrom([m.capture.name || 'screenshot'], 40, 'shot')
      : '';
}

async function addFile(collected: Collected, path: string, source: string): Promise<string> {
  const [sha256, info] = await Promise.all([sha256File(source), stat(source)]);
  collected.files.push({ path, size: info.size, source: { file: source }, sha256 });
  collected.newest = Math.max(collected.newest, info.mtimeMs);
  return sha256;
}

async function evidenceOf(collected: Collected, m: Measured, stem: string): Promise<Shot['evidence']> {
  const { evidence } = m.capture;
  if (!evidence) return undefined;
  const out: NonNullable<Shot['evidence']> = {};
  for (const part of ['actual', 'diff'] as const) {
    const source = evidence[part];
    if (!source) continue;
    await pngSize(source).catch(() =>
      Promise.reject(new Error(`${m.capture.label} (-${part}.png) is not a PNG file.`)),
    );
    out[part] = `${stem}.${part}.png`;
    await addFile(collected, out[part], source);
  }
  return out;
}

function addScans(collected: Collected, m: Measured, shot: Shot): void {
  for (const scan of m.capture.scans) {
    const { tool, findings } = findingsOf(scan, { id: shot.id, width: shot.width, height: shot.height });
    if (!collected.scans.some((s) => s.shot === shot.id)) collected.scans.push({ shot: shot.id, tool });
    collected.findings.push(...findings);
    if (collected.findings.length > maxFindings)
      throw new Error(
        `The scans hold more than ${maxFindings.toLocaleString('en')} findings; fix some, or scan fewer pages.`,
      );
  }
}

async function addShot(collected: Collected, m: Measured, variant: string, labels: Map<string, string>) {
  const { capture, info, skin, viewport } = m;
  const id = [skin, viewport.id, info.id, ...(variant ? [variant] : [])].join(':');
  const twice = labels.get(id);
  if (twice)
    throw new Error(
      `${capture.label} and ${twice} are the same shot (case ${info.id}, skin ${skin}, viewport ${viewport.id}); give their projects different skins in ${configName}, or keep one platform.`,
    );
  labels.set(id, capture.label);
  const stem = `shots/${skin}/${viewport.id}/${info.id}${variant ? `@${variant}` : ''}`;
  const sha256 = await addFile(collected, `${stem}.png`, capture.source);
  const evidence = await evidenceOf(collected, m, stem);
  const shot: Shot = {
    id,
    case: info.id,
    variant,
    skin,
    viewport: viewport.id,
    file: `${stem}.png`,
    width: m.width,
    height: m.height,
    sha256,
    ...(evidence ? { evidence } : {}),
  };
  collected.shots.push(shot);
  addScans(collected, m, shot);
}

/** Tests marked `test.fixme` in every project they were listed in: cases with nothing expected. */
function addFixmes(collected: Collected, found: Found): void {
  const captured = new Set(found.captures.map(testKey));
  for (const fixme of found.fixmes) {
    if (captured.has(testKey(fixme))) continue;
    const info = caseOf(collected.cases, fixme);
    const reasons = new Set([...(info.fixme ? info.fixme.split('; ') : []), fixme.reason]);
    info.fixme = clip([...reasons].join('; '), 2000);
  }
}

/** A test skipped in a skin's projects and run in none of them expects nothing in that skin, so
    its cells there read not captured rather than missing (a test captured nowhere is a fixme
    case, or not a case at all). */
function addSkips(collected: Collected, found: Found, config: PlaywrightConfig): void {
  const ran = new Map<string, Set<string>>();
  for (const run of found.runs) {
    const key = testKey(run);
    ran.set(key, (ran.get(key) ?? new Set()).add(place(config, run.project).skin));
  }
  const byKey = new Map([...collected.cases.values()].map((c) => [c.key, c]));
  for (const skip of found.skipped) {
    const key = testKey(skip);
    const info = byKey.get(key);
    const skin = place(config, skip.project).skin;
    if (!info || info.fixme !== undefined || ran.get(key)?.has(skin)) continue;
    info.skippedSkins = (info.skippedSkins ?? new Set()).add(skin);
  }
}

export async function collect(found: Found, config: PlaywrightConfig): Promise<Collected> {
  const collected: Collected = {
    cases: new Map(),
    shots: [],
    files: [],
    skins: new Map(),
    viewports: new Map(),
    scans: [],
    findings: [],
    newest: 0,
  };
  const measured: Measured[] = [];
  for (const capture of found.captures) measured.push(await measure(collected, capture, config));
  const variant = variantsOf(measured);
  const labels = new Map<string, string>();
  for (const m of measured) await addShot(collected, m, variant(m), labels);
  const byKey = new Map([...collected.cases.values()].map((c) => [c.key, c]));
  // A project the config maps to a viewport expects that viewport of every test it ran.
  for (const run of found.runs) {
    const mapped = place(config, run.project).viewport;
    if (mapped) byKey.get(testKey(run))?.viewports.add(mapped.id);
  }
  addFixmes(collected, found);
  addSkips(collected, found, config);
  return collected;
}
