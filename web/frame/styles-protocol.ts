/* What the check page reads of the styles a drawing uses, part of the frame's bridge (protocol.ts)
   and checked the same way: each value once with how many elements have it, never one entry per
   element. */
import type { Anchor } from './protocol.js';
import { isRecord, matches, type Shape } from './shapes.js';

export const STYLE_KINDS = [
  'text',
  'background',
  'border',
  'size',
  'family',
  'weight',
  'line',
  'space',
  'radius',
  'shadow',
] as const;
export type StyleKind = (typeof STYLE_KINDS)[number];

export interface StyleUse {
  kind: StyleKind;
  /** As the browser computes it; a colour as `#rrggbb`, or `#rrggbbaa` when it is see-through. */
  value: string;
  /** The token that gives it and is written for it, '' when no token gives it; null when the design
      has no token of this kind, or one gives it and no style writes that one (`unwritten`). */
  token: string | null;
  unwritten?: boolean | undefined;
  /** Elements that have it. */
  count: number;
  /** One of them, for a font no token names. */
  anchor?: Anchor | undefined;
}

/** Offsets set on elements that are not positioned, which then do nothing. */
export interface IdleStyle {
  properties: string[];
  count: number;
  anchor?: Anchor | undefined;
}

export interface StyleReading {
  elements: number;
  values: StyleUse[];
  idle: IdleStyle[];
}

export const STYLE_VALUES_MAX = 500;
export const STYLE_IDLE_MAX = 20;
const VALUE_MAX = 300;

const isShort = (v: unknown) => typeof v === 'string' && v.length <= VALUE_MAX;
const isCount = (v: unknown) => Number.isInteger(v) && Number(v) >= 0;
const isAnchorOrNone = (v: unknown) =>
  v === undefined || (isRecord(v) && typeof v.file === 'string' && typeof v.id === 'string');
const isListOf = (shape: Shape, max: number) => (v: unknown) =>
  Array.isArray(v) && v.length <= max && v.every((item) => isRecord(item) && matches(item, shape));

const USE: Shape = {
  kind: (v) => (STYLE_KINDS as readonly unknown[]).includes(v),
  // It is put into a style: nothing that could end one.
  value: (v) => isShort(v) && !/[;{}<>]/.test(v as string),
  token: (v) => v === null || isShort(v),
  unwritten: (v) => v === undefined || v === true,
  count: isCount,
  anchor: isAnchorOrNone,
};
const IDLE: Shape = {
  properties: (v) => Array.isArray(v) && v.length <= 4 && v.every(isShort),
  count: isCount,
  anchor: isAnchorOrNone,
};
const READING: Shape = {
  elements: isCount,
  values: isListOf(USE, STYLE_VALUES_MAX),
  idle: isListOf(IDLE, STYLE_IDLE_MAX),
};

export const isStyleReading = (v: unknown): boolean => v === undefined || (isRecord(v) && matches(v, READING));
