/* The messages of Inspect, part of the frame's bridge (protocol.ts) and checked the same way: the
   part pointed at or pressed, the parts there are, and how one of them is drawn. */
import type { Anchor, Rect } from './protocol.js';
import { isRecord, matches as fits, type Shape } from './shapes.js';

/** One copy of an element, counted as `rects` lists them. */
export interface PartRef extends Anchor {
  copy: number;
}

export interface Pointed extends PartRef {
  rect: Rect;
}

export const GROUPS = ['Text', 'Spacing', 'Look', 'Content', 'Behaviour'] as const;
export type Group = (typeof GROUPS)[number];

/** One thing said of a part. `loose`: the design has tokens for this, and none gives the value. */
export interface PartRow {
  group: Group;
  label: string;
  value: string;
  token: string | null;
  /** A colour, `#rrggbb`. */
  swatch: string | null;
  loose: boolean;
}

/** The spacing round and inside a part, in CSS pixels: top, right, bottom, left. `zoom` is how many
    of the page's pixels one of them takes. */
export interface PartBox {
  margin: number[];
  border: number[];
  padding: number[];
  zoom: number;
}

export interface PartDetail extends PartRef {
  width: number;
  height: number;
  box: PartBox;
  /** The parts around it, the outermost first. */
  path: PartRef[];
  rows: PartRow[];
}

export type PartsToFrame =
  { bd: 1; type: 'parts'; key: number } | { bd: 1; type: 'details'; key: number; part: PartRef };

export type PartsFromFrame =
  /** Under the pointer, or pressed; null for a place with no part. */
  | { bd: 1; type: 'pointed'; key: number; press: boolean; part: Pointed | null }
  /** Escape was pressed in the page: in Inspect, or in Play with nothing open to close. */
  | { bd: 1; type: 'escaped'; key: number }
  | { bd: 1; type: 'parts'; key: number; parts: PartRef[] }
  | { bd: 1; type: 'detailed'; key: number; detail: PartDetail | null };

export const PARTS_MAX = 500;
const ROWS_MAX = 40;
const PATH_MAX = 40;
const VALUE_MAX = 300;

const matches = (v: unknown, shape: Shape) => isRecord(v) && fits(v, shape);
const isListOf = (shape: Shape, max: number) => (v: unknown) =>
  Array.isArray(v) && v.length <= max && v.every((item) => matches(item, shape));
const isShort = (v: unknown) => typeof v === 'string' && v.length <= VALUE_MAX;
const isShortOrNull = (v: unknown) => v === null || isShort(v);
const isCount = (v: unknown) => Number.isInteger(v) && Number(v) >= 0;

const REF: Shape = { file: isShort, id: isShort, copy: isCount };
const RECT: Shape = { x: Number.isFinite, y: Number.isFinite, w: Number.isFinite, h: Number.isFinite };
const ROW: Shape = {
  group: (v) => (GROUPS as readonly unknown[]).includes(v),
  label: isShort,
  value: isShort,
  token: isShortOrNull,
  // It is put into a style, so only a plain colour is taken.
  swatch: (v) => v === null || (typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)),
  loose: (v) => typeof v === 'boolean',
};
const isSides = (v: unknown) => Array.isArray(v) && v.length === 4 && v.every(Number.isFinite);
const BOX: Shape = { margin: isSides, border: isSides, padding: isSides, zoom: Number.isFinite };
const DETAIL: Shape = {
  ...REF,
  width: Number.isFinite,
  height: Number.isFinite,
  box: (v) => matches(v, BOX),
  path: isListOf(REF, PATH_MAX),
  rows: isListOf(ROW, ROWS_MAX),
};
const POINTED: Shape = { ...REF, rect: (v) => matches(v, RECT) };

export const PART_COMMANDS: Record<PartsToFrame['type'], Shape> = {
  parts: { key: Number.isInteger },
  details: { key: Number.isInteger, part: (v) => matches(v, REF) },
};

export const PART_ANSWERS: Record<PartsFromFrame['type'], Shape> = {
  pointed: {
    key: Number.isInteger,
    press: (v) => typeof v === 'boolean',
    part: (v) => v === null || matches(v, POINTED),
  },
  escaped: { key: Number.isInteger },
  parts: { key: Number.isInteger, parts: isListOf(REF, PARTS_MAX) },
  detailed: { key: Number.isInteger, detail: (v) => v === null || matches(v, DETAIL) },
};
