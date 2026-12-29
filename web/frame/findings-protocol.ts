/* A finding of the checks, part of the frame's bridge (protocol.ts) and checked the same way. */
import type { Anchor } from './protocol.js';
import { isAnchor, isRecord, isShort, matches, oneOf, type Shape } from './shapes.js';
import type { StyleReading } from './styles-protocol.js';

export const FINDINGS_MAX = 500;

export const CHECKS = [
  'Accessibility',
  'Formatting',
  'Status tones',
  'Token drift',
  'Reduced motion',
  'Overflow',
  'Clipping',
  'Overlap',
  'Structure',
] as const;
export type CheckName = (typeof CHECKS)[number];
export const SEVERITIES = ['error', 'warning', 'notice'] as const;
export type Severity = (typeof SEVERITIES)[number];

/** One problem the check page measured, on the nearest element with a `data-id`; a list's copies
    and equal problems on one element are one finding with a count. */
export interface FrameFinding {
  check: CheckName;
  rule: string;
  severity: Severity;
  /** Null when no element with an id holds it. `row` is the one copy of a list's row that has it,
      where only one does. */
  anchor: (Anchor & { row?: number }) | null;
  message: string;
  /** What was measured. */
  found: string;
  count: number;
}

/** What is found on one drawing. */
export interface CheckFindings {
  findings: FrameFinding[];
  /** Findings over the limit, the least severe. */
  dropped: number;
  /** What the drawing uses, where it was asked for. */
  styles?: StyleReading;
}

const FINDING: Shape = {
  check: oneOf(CHECKS),
  rule: isShort,
  severity: oneOf(SEVERITIES),
  anchor: (v) => v === null || isAnchor(v),
  message: isShort,
  found: isShort,
  count: Number.isInteger,
};
export const isFindings = (v: unknown) =>
  Array.isArray(v) && v.length <= FINDINGS_MAX && v.every((f) => isRecord(f) && matches(f, FINDING));

/** What a check is asked for. */
export interface CheckWanted {
  colourOnly: boolean;
  /** Also what Break UI finds on the page as designed. */
  baseline?: boolean;
  /** The words were read before and have no value left behind. */
  cleanText?: boolean;
  /** Also what the drawing uses, for Styles in use. */
  styles?: boolean;
}
