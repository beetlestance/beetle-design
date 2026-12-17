/* One test result's attachments, in the order the test attached them: screenshots, the images of a
   failed comparison (`<name>-expected.png`, `-actual.png`, `-diff.png`), and axe-core scans
   (`accessibility-scan-results`), each linked to the screenshot attached just before it. */
import type { Scan, TestRef } from './capture.js';

export type Json = Record<string, unknown>;
export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export const scanName = 'accessibility-scan-results';

/** Where an attachment's bytes are: a file the report names, or base64 inside the report. */
export type Source = { path: string } | { body: string };

export interface PendingScan {
  source: Source;
  label: string;
  /** The screenshot attached just before it, if any. */
  previous: PendingShot | undefined;
  /** Every screenshot of the same result, for a scan that names its own (`shot`). */
  siblings: PendingShot[];
}

export interface PendingShot {
  ref: TestRef;
  name: string;
  label: string;
  /** The expected image of a failed comparison, else the screenshot itself. */
  path: string;
  evidence: { actual?: string; diff?: string };
  /** Filled once the scans are read. */
  scans: Scan[];
}

export interface Counts {
  jpeg: number;
  inline: number;
  /** A comparison with only a diff image. */
  partial: number;
}

type Part = 'expected' | 'actual' | 'diff';
type Kind =
  | { kind: 'shot'; name: string; path: string }
  | { kind: 'part'; name: string; part: Part; path: string }
  | { kind: 'scan'; source: Source }
  | { kind: 'count'; count: 'jpeg' | 'inline' }
  | undefined;

const partPattern = /^(.*)-(expected|actual|diff)\.png$/;

function classify(attachment: Json): Kind {
  const type = str(attachment.contentType);
  const name = str(attachment.name);
  const path = str(attachment.path);
  if (name === scanName) {
    const body = str(attachment.body);
    return path ? { kind: 'scan', source: { path } } : body ? { kind: 'scan', source: { body } } : undefined;
  }
  if (type === 'image/jpeg') return { kind: 'count', count: 'jpeg' };
  if (type !== 'image/png') return undefined;
  if (!path) return { kind: 'count', count: 'inline' };
  const part = partPattern.exec(name);
  if (part) return { kind: 'part', name: part[1] as string, part: part[2] as Part, path };
  return { kind: 'shot', name: name === 'screenshot' ? '' : name.replace(/\.png$/, ''), path };
}

interface Comparison {
  shot: PendingShot;
  expected?: string;
  actual?: string;
  diff?: string;
}

/** The screenshot a comparison stands for: the expected image as the baseline, else the actual one. */
function settle(group: Comparison, counts: Counts): PendingShot | undefined {
  const { shot, expected, actual, diff } = group;
  const path = expected ?? actual;
  if (!path) {
    counts.partial++;
    return undefined;
  }
  shot.path = path;
  if (expected && actual) shot.evidence.actual = actual;
  if (expected && diff) shot.evidence.diff = diff;
  return shot;
}

interface Reading {
  where: string;
  ref: TestRef;
  shots: PendingShot[];
  groups: Map<string, Comparison>;
  scans: PendingScan[];
  previous: PendingShot | undefined;
}

const pending = (r: Reading, name: string, path: string): PendingShot => ({
  ref: r.ref,
  name,
  label: `Attachment "${name || 'screenshot'}" of ${r.where}`,
  path,
  evidence: {},
  scans: [],
});

/** Takes one attachment in order; a scan belongs to the screenshot read just before it. */
function take(r: Reading, kind: NonNullable<Kind>, counts: Counts): void {
  if (kind.kind === 'count') counts[kind.count]++;
  else if (kind.kind === 'shot') r.shots.push((r.previous = pending(r, kind.name, kind.path)));
  else if (kind.kind === 'part') {
    const group = r.groups.get(kind.name) ?? { shot: pending(r, kind.name, '') };
    group[kind.part] = kind.path;
    r.groups.set(kind.name, group);
    r.previous = group.shot;
  } else
    r.scans.push({
      source: kind.source,
      label: `Attachment "${scanName}" of ${r.where}`,
      previous: r.previous,
      siblings: [],
    });
}

/** The screenshots and scans of one test result. */
export function readAttachments(
  attachments: readonly unknown[],
  ref: TestRef,
  counts: Counts,
): { shots: PendingShot[]; scans: PendingScan[] } {
  const where = `"${ref.titlePath.join(' › ')}" (${ref.project || 'no project'})`;
  const r: Reading = { where, ref, shots: [], groups: new Map(), scans: [], previous: undefined };
  for (const attachment of attachments) {
    const kind = isObject(attachment) ? classify(attachment) : undefined;
    if (kind) take(r, kind, counts);
  }
  const all = [...r.shots, ...[...r.groups.values()].flatMap((g) => settle(g, counts) ?? [])];
  for (const scan of r.scans) scan.siblings = all;
  return { shots: all, scans: r.scans };
}
