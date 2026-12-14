import type { BundleManifest, RevisionResponse } from '@beetle-design/contracts';
import { findingFinder, findingKeys } from './findingKeys.js';

export type Case = BundleManifest['cases'][number];
export type Shot = BundleManifest['shots'][number];
export type Finding = BundleManifest['findings'][number];
export type Labelled = { id: string; label: string };
export type Viewport = BundleManifest['viewports'][number];

/** An image the page can show: where its bytes are, its size, and its thumbnail when made. */
export interface Picture {
  src: string;
  width: number;
  height: number;
  thumbnail?: string | undefined;
  file: string;
}

/** What a case lacks or has wrong; every one is shown, none hidden. */
export interface Problems {
  findings: Finding[];
  known: boolean;
  unlisted: boolean;
  missing: { skin: string; viewport: string }[];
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
  /** Every case in manifest order. */
  cases: Case[];
  /** Every case in section order, then manifest order. */
  bySection: Case[];
  queue: QueueEntry[];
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

function problemsFor(manifest: BundleManifest, shots: Map<string, Shot[]>, findings: Map<string, Finding[]>) {
  return (item: Case): Problems => {
    const own = shots.get(item.id) ?? [];
    const captured = new Set(own.map((s) => `${s.skin}\u0000${s.viewport}`));
    const missing = manifest.skins.flatMap((skin) =>
      item.expectedViewports
        .filter((viewport) => !captured.has(`${skin.id}\u0000${viewport}`))
        .map((viewport) => ({ skin: skin.id, viewport })),
    );
    return {
      findings: own.flatMap((s) => findings.get(s.id) ?? []),
      known: item.status === 'known-issue',
      unlisted: item.status === 'unlisted',
      missing,
    };
  };
}

export const hasProblems = (p: Problems) => p.findings.length > 0 || p.known || p.unlisted || p.missing.length > 0;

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
    const value = item ? find(item) : { findings: [], known: false, unlisted: false, missing: [] };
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
  const bySection = sectionOrder(manifest.cases);
  return {
    project: response.project,
    revision: response.revision,
    skins: manifest.skins,
    viewports: manifest.viewports,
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
        file: shot.file,
        thumbnail: t && blobUrl(t),
      };
    },
    board: (caseId, viewport) => {
      const file = boards.get(`${caseId}\u0000${viewport}`);
      const sha = file ? response.files[file] : undefined;
      const image = sha ? response.images[sha] : undefined;
      if (!file || !sha || !image) return undefined;
      return {
        src: blobUrl(sha),
        width: image.width,
        height: image.height,
        file,
        thumbnail: blobUrl(image.thumbnail.sha256),
      };
    },
  };
}
