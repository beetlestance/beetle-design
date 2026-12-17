/* What a pushed bundle must satisfy beyond its schema, and what a revision reports. */
import { expectedSkinsOf, type BundleManifest } from '@beetle-design/contracts';
import { limits, manifestPath } from './limits.js';

export interface FileEntry {
  path: string;
  size: number;
  sha256: string;
}

/** A bundle file the installation holds itself (the sample), with its bytes. */
export interface BundleFile extends FileEntry {
  bytes: Uint8Array;
}

/** A bundle file read piece by piece, so an import of gigabytes never sits in memory whole. */
export interface SourceFile extends FileEntry {
  read(offset: number, length: number): Promise<Uint8Array>;
}

export interface RevisionSummary {
  cases: number;
  shots: number;
  skins: number;
  viewports: number;
  boards: number;
  scannedShots: number;
  findings: number;
  missingShots: number;
}

/** The first problem with a file list on its own, before any byte is sent. */
export function fileListProblem(files: readonly FileEntry[]): string | undefined {
  const seen = new Set<string>();
  for (const file of files) {
    if (seen.has(file.path)) return `${file.path} is listed twice.`;
    seen.add(file.path);
    if (file.path !== manifestPath && file.size > limits.imageBytes)
      return `${file.path} is ${file.size} bytes; the limit for one image is ${limits.imageBytes} (40 MiB).`;
  }
  const manifest = files.find((file) => file.path === manifestPath);
  if (!manifest) return `The bundle has no ${manifestPath}.`;
  if (manifest.size > limits.manifestBytes)
    return `${manifestPath} is ${manifest.size} bytes; the limit is ${limits.manifestBytes} (16 MiB).`;
  return undefined;
}

/** A failed comparison's own images (this run's actual and diff), named by its shot. */
export const evidenceFiles = (manifest: BundleManifest): string[] =>
  manifest.shots.flatMap((s) => [s.evidence?.actual, s.evidence?.diff].filter((f): f is string => !!f));

/** Every image file the manifest names: shots, boards and comparison evidence. */
export const imageFiles = (manifest: BundleManifest): string[] => [
  ...manifest.shots.map((s) => s.file),
  ...manifest.boards.map((b) => b.file),
  ...evidenceFiles(manifest),
];

function duplicate(ids: readonly string[]): string | undefined {
  const seen = new Set<string>();
  return ids.find((id) => (seen.has(id) ? true : (seen.add(id), false)));
}

/** The first disagreement between a valid manifest and the files that were sent. */
export function manifestProblem(manifest: BundleManifest, files: readonly FileEntry[]): string | undefined {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const twice = duplicate(manifest.shots.map((shot) => shot.id)) ?? duplicate(manifest.cases.map((c) => c.id));
  if (twice) return `The id ${twice} is used twice in the manifest.`;
  for (const shot of manifest.shots) {
    const file = byPath.get(shot.file);
    if (!file) return `Shot ${shot.id} names ${shot.file}, which was not sent.`;
    if (file.sha256 !== shot.sha256)
      return `${shot.file} does not match the SHA-256 the manifest gives for shot ${shot.id}.`;
  }
  const missingBoard = manifest.boards.find((board) => !byPath.has(board.file));
  if (missingBoard) return `A board names ${missingBoard.file}, which was not sent.`;
  const missingEvidence = evidenceFiles(manifest).find((file) => !byPath.has(file));
  if (missingEvidence) return `A shot's evidence names ${missingEvidence}, which was not sent.`;
  const referenced = new Set([manifestPath, ...imageFiles(manifest)]);
  const extra = files.find((file) => !referenced.has(file.path));
  return extra ? `${extra.path} was sent but the manifest does not name it.` : undefined;
}

/** Counts a reviewer sees on Home. Missing means expected by a case but not captured. */
export function summarize(manifest: BundleManifest): RevisionSummary {
  const captured = new Set(manifest.shots.map((s) => `${s.case}\u0000${s.skin}\u0000${s.viewport}`));
  const expected = manifest.cases.flatMap((c) =>
    expectedSkinsOf(manifest, c).flatMap((skin) => c.expectedViewports.map((v) => `${c.id}\u0000${skin.id}\u0000${v}`)),
  );
  return {
    cases: manifest.cases.length,
    shots: manifest.shots.length,
    skins: manifest.skins.length,
    viewports: manifest.viewports.length,
    boards: manifest.boards.length,
    scannedShots: new Set(manifest.scans.map((scan) => scan.shot)).size,
    findings: manifest.findings.length,
    missingShots: new Set(expected.filter((key) => !captured.has(key))).size,
  };
}

/** A project id from the product name: lower case, words joined by hyphens. */
export function projectIdFrom(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || 'project';
}
