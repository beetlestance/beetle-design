import { expectedSkinsOf, type BundleManifest, type RevisionResponse } from '@beetle-design/contracts';
import { findingFinder, findingKeys } from './findingKeys.js';

export type Case = BundleManifest['cases'][number];
export type Shot = BundleManifest['shots'][number];
export type Finding = BundleManifest['findings'][number];
export type Labelled = { id: string; label: string };
export type Viewport = BundleManifest['viewports'][number];

/** An image the page can show: where its bytes are, its size, and its thumbnail when made. */
export interface Picture {
  src: string;
  /** In the image's own pixels, as findings, pins and regions are. */
  width: number;
  height: number;
  /** Image pixels to one CSS pixel; `cssSize` is the size the picture is shown at. */
  density: number;
  thumbnail?: string | undefined;
  file: string;
  /** The image's hash, when the page needs it beyond `src` (for example to compare it). */
  sha256?: string | undefined;
}

/** How densely a picture of this width was taken: its width over its viewport's width in CSS
    pixels when that is a whole number from 2 to 4 (a `deviceScaleFactor` of 2), else 1. */
function densityOf(width: number, viewport: number | undefined): number {
  const times = viewport ? width / viewport : 1;
  return Number.isInteger(times) && times >= 2 && times <= 4 ? times : 1;
}

/** A picture's size in CSS pixels, its size at 1:1. What has no density is taken as it is. */
export const cssSize = (p: { width: number; height: number; density?: number }) => ({
  width: p.width / (p.density ?? 1),
  height: p.height / (p.density ?? 1),
});

/** A skin and viewport a case expects but has no shot in; `has` is a skin that has one there. */
export interface Missing {
  skin: string;
  viewport: string;
  has?: string | undefined;
}

/** What a case lacks or has wrong; every one is shown, none hidden. */
export interface Problems {
  findings: Finding[];
  /** A known issue; one that expects nothing and has no shot is `notCaptured` instead. */
  known: boolean;
  /** Nothing captured on purpose (a `known-issue` case that expects nothing and has no shot, such
      as a `test.fixme`): its note. */
  notCaptured: string | undefined;
  unlisted: boolean;
  missing: Missing[];
  /** Shots whose screenshot comparison failed in the run that made the bundle. */
  changed: Shot[];
}

/** A failed comparison's images from the run: this run's actual image and the tool's diff. */
export interface Evidence {
  actual?: Picture | undefined;
  diff?: Picture | undefined;
}

export interface QueueEntry {
  item: Case;
  /** Problems or the rest from the bundle alone; the review file adds comment groups. */
  group: 'waiting' | 'changed' | 'problems' | 'open' | 'rest';
}

export interface ReviewModel {
  project: RevisionResponse['project'];
  revision: RevisionResponse['revision'];
  skins: Labelled[];
  viewports: Viewport[];
  /** The density of an image `width` pixels wide taken in `viewport`. */
  density: (width: number, viewport: string) => number;
  /** Every case in manifest order. */
  cases: Case[];
  /** Every case in section order, then manifest order. */
  bySection: Case[];
  queue: QueueEntry[];
  /** Matrix only, in a project with a design: stand-ins for its states that no case implements. */
  absent?: ReadonlySet<string>;
  caseById: (id: string) => Case | undefined;
  shotsOf: (caseId: string) => Shot[];
  shotById: (shotId: string) => Shot | undefined;
  problemsOf: (caseId: string) => Problems;
  findingsOf: (shotId: string) => Finding[];
  /** Every finding in manifest order. */
  findings: Finding[];
  /** The finding's stable key, its id in links (`finding=`): the same finding keeps it in later revisions. */
  findingKey: (finding: Finding) => string;
  /** The finding a link's key names, if this revision still has it; a box key may match a box a grid line away. */
  findingByKey: (key: string) => Finding | undefined;
  /** The bundle says which cases should exist: the manifest's `caseList`, or else any case not unlisted. */
  caseList: boolean;
  /** A failed comparison's images, when the shot has them. */
  evidence: (shot: Shot) => Evidence | undefined;
  scanned: (shotId: string) => boolean;
  scannedCount: number;
  shotCount: number;
  hasBoard: (caseId: string) => boolean;
  picture: (shot: Shot) => Picture;
  board: (caseId: string, viewport: string) => Picture | undefined;
}

/** Blobs are served only by hash, from the session-scoped endpoint. */
export const blobUrl = (sha256: string) => `/api/v1/blobs/${sha256}`;

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

/** Every expected skin and viewport without a shot, with a skin that has one there. A skin the
    case leaves out (a test skipped in that project) is not captured there, never missing. */
function missingOf(manifest: BundleManifest, item: Case, own: Shot[]): Missing[] {
  const captured = new Set(own.map((s) => `${s.skin}\u0000${s.viewport}`));
  return expectedSkinsOf(manifest, item).flatMap((skin) =>
    item.expectedViewports
      .filter((viewport) => !captured.has(`${skin.id}\u0000${viewport}`))
      .map((viewport) => ({ skin: skin.id, viewport, has: own.find((s) => s.viewport === viewport)?.skin })),
  );
}

function problemsFor(manifest: BundleManifest, shots: Map<string, Shot[]>, findings: Map<string, Finding[]>) {
  return (item: Case): Problems => {
    const own = shots.get(item.id) ?? [];
    // A known issue that expects nothing and has nothing was not captured on purpose (test.fixme).
    const uncaptured = item.status === 'known-issue' && own.length === 0 && item.expectedViewports.length === 0;
    return {
      findings: own.flatMap((s) => findings.get(s.id) ?? []),
      known: item.status === 'known-issue' && !uncaptured,
      notCaptured: uncaptured ? item.note || 'no reason given' : undefined,
      unlisted: item.status === 'unlisted',
      missing: missingOf(manifest, item, own),
      changed: own.filter((s) => s.evidence),
    };
  };
}

export const hasProblems = (p: Problems) =>
  p.findings.length > 0 ||
  p.known ||
  p.notCaptured !== undefined ||
  p.unlisted ||
  p.missing.length > 0 ||
  p.changed.length > 0;

/** Cases in section order (sections as they first appear), then manifest order. */
function sectionOrder(cases: Case[]): Case[] {
  const sections = [...new Set(cases.map((c) => c.section))];
  return cases
    .map((item, index) => ({ item, index, section: sections.indexOf(item.section) }))
    .sort((a, b) => a.section - b.section || a.index - b.index)
    .map(({ item }) => item);
}

/** Problems first (findings, known issues, missing shots, unlisted cases), then the rest; each
    group in section order. `reviewQueue` adds the comment groups. */
function queueOf(bySection: Case[], problems: (id: string) => Problems): QueueEntry[] {
  const entries = bySection.map((item) => ({
    item,
    group: hasProblems(problems(item.id)) ? ('problems' as const) : ('rest' as const),
  }));
  return [...entries.filter((e) => e.group === 'problems'), ...entries.filter((e) => e.group === 'rest')];
}

/** Builds lookups once per revision so moving between cases does no scanning. */
export function buildModel(response: RevisionResponse, manifest: BundleManifest): ReviewModel {
  const shots = groupBy(manifest.shots, (s) => s.case);
  const cases = new Map(manifest.cases.map((c) => [c.id, c]));
  const findings = groupBy(manifest.findings, (f) => f.shot);
  const find = problemsFor(manifest, shots, findings);
  const problemCache = new Map<string, Problems>();
  const problemsOf = (id: string): Problems => {
    const cached = problemCache.get(id);
    if (cached) return cached;
    const item = cases.get(id);
    const value = item
      ? find(item)
      : { findings: [], known: false, notCaptured: undefined, unlisted: false, missing: [], changed: [] };
    problemCache.set(id, value);
    return value;
  };
  const shotIds = new Map(manifest.shots.map((s) => [s.id, s]));
  const scanned = new Set(manifest.scans.map((s) => s.shot).filter((id) => shotIds.has(id)));
  const keys = findingKeys(manifest.findings);
  const findingByKey = findingFinder(manifest.findings, keys);
  const boardCases = new Set(manifest.boards.map((b) => b.case));
  const boards = new Map(manifest.boards.map((b) => [`${b.case}\u0000${b.viewport}`, b.file]));
  const thumb = (sha: string) => response.images[sha]?.thumbnail.sha256;
  const widths = new Map(manifest.viewports.map((v) => [v.id, v.width]));
  const density = (width: number, viewport: string) => densityOf(width, widths.get(viewport));
  const fileImage = (file: string | undefined, viewport: string): Picture | undefined => {
    const sha = file ? response.files[file] : undefined;
    const image = sha ? response.images[sha] : undefined;
    if (!file || !sha || !image) return undefined;
    const thumbnail = blobUrl(image.thumbnail.sha256);
    const { width, height } = image;
    return { src: blobUrl(sha), width, height, density: density(width, viewport), file, thumbnail, sha256: sha };
  };
  const bySection = sectionOrder(manifest.cases);
  return {
    project: response.project,
    revision: response.revision,
    skins: manifest.skins,
    viewports: manifest.viewports,
    density,
    cases: manifest.cases,
    bySection,
    queue: queueOf(bySection, problemsOf),
    caseById: (id) => cases.get(id),
    shotsOf: (id) => shots.get(id) ?? [],
    shotById: (id) => shotIds.get(id),
    problemsOf,
    findingsOf: (id) => findings.get(id) ?? [],
    findings: manifest.findings,
    findingKey: (f) => keys.get(f) ?? '',
    findingByKey,
    caseList: manifest.caseList ?? manifest.cases.some((c) => c.status !== 'unlisted'),
    scanned: (id) => scanned.has(id),
    scannedCount: scanned.size,
    shotCount: manifest.shots.length,
    hasBoard: (id) => boardCases.has(id),
    picture: (shot) => {
      const t = thumb(shot.sha256);
      return {
        src: blobUrl(shot.sha256),
        width: shot.width,
        height: shot.height,
        density: density(shot.width, shot.viewport),
        file: shot.file,
        thumbnail: t && blobUrl(t),
      };
    },
    board: (caseId, viewport) => fileImage(boards.get(`${caseId}\u0000${viewport}`), viewport),
    evidence: (shot) =>
      shot.evidence && {
        actual: fileImage(shot.evidence.actual, shot.viewport),
        diff: fileImage(shot.evidence.diff, shot.viewport),
      },
  };
}
