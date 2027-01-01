import { type LoadResult, isLoadTime } from './laps.js';
/* The messages between the viewer and the design frame, checked on both sides: the frame is an
   opaque-origin sandbox running a design's markup, so neither side trusts the other's shape. */
import {
  CHECKS,
  FINDINGS_MAX,
  type CheckWanted,
  isFindings,
  SEVERITIES,
  type CheckFindings,
  type CheckName,
  type FrameFinding,
  type Severity,
} from './findings-protocol.js';
import { isStyleReading } from './styles-protocol.js';
import { PART_ANSWERS, PART_COMMANDS, type PartsFromFrame, type PartsToFrame } from './parts-protocol.js';
import { MOTION_ANSWERS, MOTION_COMMANDS, type MotionFromFrame, type MotionToFrame } from './motion-protocol.js';
import { PINCH_COMMANDS, type PinchToFrame, type Pinched } from './pinch-protocol.js';
import { ARRIVING, PLAY_ANSWERS, type Arriving, type PlayFromFrame } from './play-protocol.js';
import * as shape from './shapes.js';
import { TEXT_MAX, type Shape } from './shapes.js';

/** Everything the runtime needs to draw one screen in one state. */
export interface LoadPayload extends Arriving {
  /** Echoed by every answer, so a late answer to an earlier load is ignored. */
  key: number;
  skin: string;
  tokens: { all: Record<string, string>; skins: Record<string, Record<string, string>> };
  css: string;
  /** content.schema.json: the source of a content key's default. */
  schema: Record<string, unknown>;
  components: Record<string, string>;
  screen: string;
  screenPath: string;
  fixture: Record<string, unknown>;
  /** What the state opens (address.ts), or null; `state`, its id, where `data-when` asks. */
  open: string | null;
  state?: string;
  /** Run mode: `data-press` works. */
  run: boolean;
  /** A press reports the element under it, for a comment's pin. */
  pin?: boolean;
  /** Inspect: the page tells the part pointed at or pressed, and does nothing else. */
  inspect?: boolean;
  /** A thumbnail: nothing on it moves. */
  still?: boolean;
  /** A worker comparison or check, with no live interaction or scrolling to a comment. */
  compact?: boolean;
  /** Ways of looking at the page besides its size; left out, none. */
  conditions?: Condition[];
}

/** Text at 130, 150 or 200 % (the text itself, not the page zoomed), and right to left. */
export const CONDITIONS = ['text130', 'text150', 'text200', 'rtl'] as const;
export { CHECKS, FINDINGS_MAX, SEVERITIES, TEXT_MAX };
export type { CheckName, CheckWanted, FrameFinding, Severity };

export type Condition = (typeof CONDITIONS)[number];

/** What stays the same for one design version. A frame is sent it once and keeps it, and a load
    names it by `id`. */
export type Shared = Pick<LoadPayload, 'tokens' | 'css' | 'schema' | 'components'>;

/** The rest of a `LoadPayload`: what a load sends every time. */
export type Page = Omit<LoadPayload, keyof Shared>;

/** `content` comes with the first load that names an `id`, or again after `unshared`. */
export interface SharedRef {
  id: number;
  content?: Shared;
}

/** What checking one drawing answers. */
export interface Checked extends CheckFindings {
  previewReady?: boolean;
  baseline?: LookFinding[];
  /** How long each part of the check took, in milliseconds. */
  took?: Record<string, number>;
}

/** One element of a design: the file that holds it and its `data-id`. */
export interface Anchor {
  file: string;
  id: string;
}

export const anchorKey = (a: Anchor) => `${a.file}#${a.id}`;

/** An element to scroll to; `row` says which of a list's copies, when the first is not the one. */
export type Revealed = Anchor & { row?: number | undefined };

/** The element pressed and the 0..1 offset of the press inside it; in a list, on which row. */
export interface Hit extends Revealed {
  fx: number;
  fy: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An element as it is drawn, for Compare. */
export interface Measured extends Anchor {
  /** Which of a list's copies. */
  copy: number;
  /** The nearest element with an id around it, by its place in the list. */
  parent: number | null;
  /** On the page, however far it is scrolled. */
  rect: Rect;
  /** What a reader sees, by name; one that paints nothing is left out. */
  styles: Record<string, string>;
  /** Fingerprints of what else it paints and how its words are set; bare and whole: paint.ts. */
  like: string;
  set: string;
  bare: boolean;
  whole: boolean;
}

export const MEASURED_MAX = 2000;

/** What Break UI finds on a page. Broken: cannot be read or reached, or the page scrolls sideways.
    Ugly: readable but clearly wrong. Fragile: fine now, one step from breaking. */
export const LEVELS = ['broken', 'ugly', 'fragile'] as const;
export type Level = (typeof LEVELS)[number];

export const RULES = [
  'page-scrolls-sideways',
  'scrolls-both-ways',
  'out-of-reach',
  'text-cut-off',
  'text-spills-out',
  'lies-over-another',
  'unformatted-value',
  'touches-neighbour',
  'squashed',
  'badge-wraps',
  'word-broken',
  'letters-cut',
  'cut-no-way-to-read',
] as const;
export type Rule = (typeof RULES)[number];

/** A finding named: what `explain` asks about. */
export interface Wanted {
  rule: Rule;
  /** The element first, then the other one of two that meet; none when no element with an id holds it. */
  anchors: Anchor[];
}

export interface LookFinding extends Wanted {
  level: Level;
  /** A few words: "Out of reach". */
  message: string;
  /** A sentence or two, with what was measured. */
  happens: string;
  /** Which copy of a list's row the first one is; null outside a list. */
  row: number | null;
  /** Which of the first anchor's copies on screen it is, in the order `rects` gives them. */
  copy: number;
  /** What a reader sees of it; null when it shows no text. */
  part: Part | null;
  /** Equal ones on the page. */
  count: number;
}

/** What may hold a text: a painted circle, a small painted box, or something to press. */
export const BOXES = ['round badge', 'badge', 'button'] as const;

export interface Part {
  /** Its text, the start of it. */
  text: string;
  box: (typeof BOXES)[number] | null;
  /** Lines its text is on. */
  lines: number;
  /** The pieces of a word cut in two, one for each line; null when none is. */
  split: string[] | null;
}

export interface Explained extends LookFinding {
  /** Why, in one or two sentences; null when it is not known. */
  cause: string | null;
  /** CSS that was applied to the page and removed the problem with nothing new; null when none did. */
  fix: string | null;
}

/** The same problem in the same place, on any drawing of a screen: how two looks are compared.
    Which of two that meet comes first depends on where they are, so their order does not count. */
export const lookKey = ({ rule, anchors }: Wanted) => [rule, ...anchors.map(anchorKey).sort()].join('|');

export const WANTED_MAX = 50;
export const CSS_MAX = 1000;

/** Rows one list draws; a longer one is a problem in the design. */
export const ROWS_MAX = 1000;

export type ToFrame =
  | PartsToFrame
  | MotionToFrame
  | PinchToFrame
  | { bd: 1; type: 'load'; payload: Page; shared: SharedRef }
  | { bd: 1; type: 'rects'; key: number; anchors: Anchor[] }
  | { bd: 1; type: 'elements'; key: number }
  /** Scrolls the page to an element. */
  | { bd: 1; type: 'focus'; key: number; anchor: Revealed }
  | { bd: 1; type: 'reveal'; key: number; anchor: Revealed }
  /** How every element is drawn, once the frame is this wide; `look` comes back with the answer. */
  | { bd: 1; type: 'measure'; key: number; width: number; look: string }
  /** A hash of what a reader gets of the page (seen.ts), once the frame is this wide. */
  | { bd: 1; type: 'see'; key: number; width: number; styles?: boolean }
  /** The check page only: check what is drawn, once the frame is this wide. */
  | ({ bd: 1; type: 'check'; key: number; width: number } & CheckWanted)
  /** The check page only: everything Break UI finds on what is drawn. */
  | { bd: 1; type: 'look'; key: number; width: number }
  /** The check page only: the cause and a tried fix of some of what `look` found. */
  | { bd: 1; type: 'explain'; key: number; width: number; wanted: Wanted[] };

export type FromFrame =
  | PartsFromFrame
  | MotionFromFrame
  | PlayFromFrame
  | { bd: 1; type: 'ready' }
  /** Someone pressed, scrolled or typed in the page. */
  | { bd: 1; type: 'acted' }
  | LoadResult
  /** The load named shared content this frame does not hold: nothing is drawn until it is sent. */
  | { bd: 1; type: 'unshared'; key: number }
  | { bd: 1; type: 'opened'; key: number; id: string | null }
  /** Every place each asked element is shown, by `anchorKey`; none for a hidden one. */
  | { bd: 1; type: 'focused'; key: number; rects: Rect[]; scrolled: boolean }
  | { bd: 1; type: 'rects'; key: number; rects: Record<string, Rect[]> }
  /** The elements on screen a comment can name. */
  | { bd: 1; type: 'elements'; key: number; anchors: Anchor[] }
  | { bd: 1; type: 'picked'; key: number; hit: Hit | null }
  | { bd: 1; type: 'measured'; key: number; look: string; elements: Measured[] }
  /** Null when the page could not be read. */
  | { bd: 1; type: 'seen'; key: number; hash: string | null }
  | { bd: 1; type: 'moved'; key: number }
  /** `reason` says why the checks did not finish; `dropped`, how many findings were over the limit. */
  | ({ bd: 1; type: 'checked'; key: number; reason: string | null } & Checked)
  | { bd: 1; type: 'looked'; key: number; reason: string | null; findings: LookFinding[]; dropped: number }
  /** Those asked for that are on the page and were reached in time: ask again for the others. */
  | { bd: 1; type: 'explained'; key: number; reason: string | null; findings: Explained[] }
  | { bd: 1; type: 'unscrolled'; key: number; dx: number; dy: number }
  | Pinched;

const isCount = (v: unknown) => Number.isInteger(v) && Number(v) >= 0;
const isFew = (v: unknown) => Array.isArray(v) && v.length <= 2 && v.every(shape.isAnchor);
const WANTED: Shape = { rule: shape.oneOf(RULES), anchors: isFew };
const isSplit = (v: unknown) => v === null || (shape.isStrings(v) && v.length <= TEXT_MAX && v.every(shape.isShort));
const PART: Shape = {
  text: shape.isShort,
  box: (v) => v === null || shape.oneOf(BOXES)(v),
  lines: isCount,
  split: isSplit,
};
const LOOKED: Shape = {
  ...WANTED,
  level: shape.oneOf(LEVELS),
  message: shape.isShort,
  happens: shape.isShort,
  row: (v) => v === null || isCount(v),
  copy: isCount,
  part: (v) => v === null || (shape.isRecord(v) && shape.matches(v, PART)),
  count: isCount,
};
const EXPLAINED: Shape = {
  ...LOOKED,
  cause: (v) => v === null || shape.isShort(v),
  fix: (v) => v === null || (typeof v === 'string' && v.length <= CSS_MAX),
};
const isListOf = (fields: Shape, max: number) => (v: unknown) =>
  Array.isArray(v) && v.length <= max && v.every((f) => shape.isRecord(f) && shape.matches(f, fields));

const SHARED: Shape = {
  tokens: shape.isTokens,
  css: shape.isText,
  schema: shape.isRecord,
  components: shape.isStringMap,
};

const isSharedRef = (v: unknown) =>
  shape.isRecord(v) &&
  Number.isInteger(v.id) &&
  (v.content === undefined || (shape.isRecord(v.content) && shape.matches(v.content, SHARED)));

const PAGE: Shape = {
  key: Number.isInteger,
  skin: shape.isText,
  screen: shape.isText,
  screenPath: shape.isText,
  fixture: shape.isRecord,
  open: shape.isStringOrNull,
  state: (v) => v === undefined || typeof v === 'string',
  run: (v) => typeof v === 'boolean',
  ...ARRIVING,
  pin: (v) => v === undefined || typeof v === 'boolean',
  inspect: (v) => v === undefined || typeof v === 'boolean',
  still: (v) => v === undefined || typeof v === 'boolean',
  compact: (v) => v === undefined || typeof v === 'boolean',
  conditions: (v) => v === undefined || (Array.isArray(v) && v.every(shape.oneOf(CONDITIONS))),
};

const COMMANDS: Record<ToFrame['type'], Shape> = {
  ...PART_COMMANDS,
  ...MOTION_COMMANDS,
  ...PINCH_COMMANDS,
  load: { payload: (v) => shape.isRecord(v) && shape.matches(v, PAGE), shared: isSharedRef },
  rects: { key: Number.isInteger, anchors: shape.isAnchors },
  elements: { key: Number.isInteger },
  focus: { key: Number.isInteger, anchor: shape.isAnchor },
  reveal: { key: Number.isInteger, anchor: shape.isAnchor },
  measure: { key: Number.isInteger, width: Number.isInteger, look: (v) => typeof v === 'string' },
  see: { key: Number.isInteger, width: Number.isInteger },
  check: {
    key: Number.isInteger,
    width: Number.isInteger,
    colourOnly: (v) => typeof v === 'boolean',
    styles: shape.optionalFlag,
    baseline: shape.optionalFlag,
    cleanText: shape.optionalFlag,
  },
  look: { key: Number.isInteger, width: Number.isInteger },
  explain: { key: Number.isInteger, width: Number.isInteger, wanted: isListOf(WANTED, WANTED_MAX) },
};

export function parseToFrame(data: unknown): ToFrame | undefined {
  if (!shape.isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(COMMANDS, data.type)) return undefined;
  return shape.matches(data, COMMANDS[data.type as ToFrame['type']]) ? (data as ToFrame) : undefined;
}

const ANSWERS: Record<FromFrame['type'], Shape> = {
  ...PART_ANSWERS,
  ...MOTION_ANSWERS,
  ...PLAY_ANSWERS,
  ready: {},
  acted: {},
  result: {
    key: Number.isInteger,
    ok: (v) => typeof v === 'boolean',
    reason: shape.isStringOrNull,
    ms: Number.isFinite,
    took: isLoadTime,
  },
  unshared: { key: Number.isInteger },
  opened: { key: Number.isInteger, id: shape.isStringOrNull },
  focused: {
    key: Number.isInteger,
    rects: (v) => Array.isArray(v) && v.length <= 32 && v.every(shape.isRect),
    scrolled: (v) => typeof v === 'boolean',
  },
  rects: {
    key: Number.isInteger,
    rects: (v) =>
      shape.isRecord(v) && Object.values(v).every((list) => Array.isArray(list) && list.every(shape.isRect)),
  },
  elements: { key: Number.isInteger, anchors: shape.isAnchors },
  picked: { key: Number.isInteger, hit: shape.isHit },
  measured: {
    key: Number.isInteger,
    look: (v) => typeof v === 'string',
    elements: (v) => Array.isArray(v) && v.length <= MEASURED_MAX && v.every(shape.isMeasured),
  },
  seen: { key: Number.isInteger, hash: (v) => v === null || shape.isShort(v) },
  moved: { key: Number.isInteger },
  unscrolled: { key: Number.isInteger, dx: shape.isWithin, dy: shape.isWithin },
  wheel: { delta: shape.isWithin, mode: (v) => v === 0 || v === 1 || v === 2, x: shape.isWithin, y: shape.isWithin },
  gesture: {
    start: (v) => typeof v === 'boolean',
    scale: (v) => shape.isWithin(v) && Number(v) > 0,
    x: shape.isWithin,
    y: shape.isWithin,
  },
  checked: {
    previewReady: (v) => v === undefined || typeof v === 'boolean',
    baseline: (v) => v === undefined || isListOf(LOOKED, FINDINGS_MAX)(v),
    key: Number.isInteger,
    reason: shape.isStringOrNull,
    findings: isFindings,
    dropped: Number.isInteger,
    styles: isStyleReading,
    took: (v) => v === undefined || (shape.isRecord(v) && Object.values(v).every(shape.isWithin)),
  },
  looked: {
    key: Number.isInteger,
    reason: shape.isStringOrNull,
    findings: isListOf(LOOKED, FINDINGS_MAX),
    dropped: Number.isInteger,
  },
  explained: { key: Number.isInteger, reason: shape.isStringOrNull, findings: isListOf(EXPLAINED, WANTED_MAX) },
};

export function parseFromFrame(data: unknown): FromFrame | undefined {
  if (!shape.isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(ANSWERS, data.type)) return undefined;
  return shape.matches(data, ANSWERS[data.type as FromFrame['type']]) ? (data as FromFrame) : undefined;
}
