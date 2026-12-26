/* The messages between the viewer and the design frame, checked on both sides: the frame is an
   opaque-origin sandbox running a design's markup, so neither side trusts the other's shape. */
import { PART_ANSWERS, PART_COMMANDS, type PartsFromFrame, type PartsToFrame } from './parts-protocol.js';

/** Everything the runtime needs to draw one screen in one state. */
export interface LoadPayload {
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
  /** Run mode: `data-opens` triggers work. */
  run: boolean;
  /** The data-ids this screen's states open: the only ones a trigger may open. */
  opens: string[];
  /** A press reports the element under it, for a comment's pin. */
  pin?: boolean;
  /** Inspect: the page tells the part pointed at or pressed, and does nothing else. */
  inspect?: boolean;
  /** A thumbnail: nothing on it moves. */
  still?: boolean;
  /** Ways of looking at the page besides its size; left out, none. */
  conditions?: Condition[];
}

/** Text twice as large (the text itself, not the page zoomed), and right to left. */
export const CONDITIONS = ['text200', 'rtl'] as const;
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

/** One element of a design: the file that holds it and its `data-id`. */
export interface Anchor {
  file: string;
  id: string;
}

export const anchorKey = (a: Anchor) => `${a.file}#${a.id}`;

/** An element to scroll to; `row` says which of a list's copies, when the first is not the one. */
export type Revealed = Anchor & { row?: number | undefined };

/** The element pressed and the 0..1 offset of the press inside it. */
export interface Hit extends Anchor {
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
}

export const MEASURED_MAX = 2000;

export const CHECKS = [
  'Accessibility',
  'Formatting',
  'Status tones',
  'Token drift',
  'Overflow',
  'Clipping',
  'Overlap',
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
  /** Null when no element with an id holds it. */
  anchor: Anchor | null;
  message: string;
  /** What was measured. */
  found: string;
  count: number;
}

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
export const FINDINGS_MAX = 500;
export const TEXT_MAX = 300;

export type ToFrame =
  | PartsToFrame
  | { bd: 1; type: 'load'; payload: Page; shared: SharedRef }
  | { bd: 1; type: 'rects'; key: number; anchors: Anchor[] }
  | { bd: 1; type: 'elements'; key: number }
  /** Scrolls the page to an element. */
  | { bd: 1; type: 'reveal'; key: number; anchor: Revealed }
  /** How every element is drawn, once the frame is this wide; `look` comes back with the answer. */
  | { bd: 1; type: 'measure'; key: number; width: number; look: string }
  /** The check page only: check what is drawn, once the frame is this wide. */
  | { bd: 1; type: 'check'; key: number; width: number; colourOnly: boolean }
  /** The check page only: everything Break UI finds on what is drawn. */
  | { bd: 1; type: 'look'; key: number; width: number }
  /** The check page only: the cause and a tried fix of some of what `look` found. */
  | { bd: 1; type: 'explain'; key: number; width: number; wanted: Wanted[] };

export type FromFrame =
  | PartsFromFrame
  | { bd: 1; type: 'ready' }
  | { bd: 1; type: 'result'; key: number; ok: boolean; reason: string | null; ms: number }
  /** The load named shared content this frame does not hold: nothing is drawn until it is sent. */
  | { bd: 1; type: 'unshared'; key: number }
  | { bd: 1; type: 'opened'; key: number; id: string | null }
  /** Every place each asked element is shown, by `anchorKey`; none for a hidden one. */
  | { bd: 1; type: 'rects'; key: number; rects: Record<string, Rect[]> }
  /** The elements on screen a comment can name. */
  | { bd: 1; type: 'elements'; key: number; anchors: Anchor[] }
  | { bd: 1; type: 'picked'; key: number; hit: Hit | null }
  | { bd: 1; type: 'measured'; key: number; look: string; elements: Measured[] }
  /** The page scrolled or was resized: rects asked before are stale. */
  | { bd: 1; type: 'moved'; key: number }
  /** `reason` says why the checks did not finish; `dropped`, how many findings were over the limit. */
  | { bd: 1; type: 'checked'; key: number; reason: string | null; findings: FrameFinding[]; dropped: number }
  | { bd: 1; type: 'looked'; key: number; reason: string | null; findings: LookFinding[]; dropped: number }
  /** Those asked for that are on the page and were reached in time: ask again for the others. */
  | { bd: 1; type: 'explained'; key: number; reason: string | null; findings: Explained[] }
  | Pinched;

/** A pinch over the page, which the frame cancelled: the viewer zooms its board instead. `x` and
    `y` are the pointer in the frame's own pixels. A `wheel` is a Ctrl/⌘ wheel event; a `gesture` is
    Safari's, `scale` being relative to its start. */
export type Pinched =
  | { bd: 1; type: 'wheel'; delta: number; mode: number; x: number; y: number }
  | { bd: 1; type: 'gesture'; start: boolean; scale: number; x: number; y: number };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const isStringMap = (v: unknown): v is Record<string, string> =>
  isRecord(v) && Object.values(v).every((s) => typeof s === 'string');
const isStringOrNull = (v: unknown) => v === null || typeof v === 'string';
const isRect = (v: unknown) => isRecord(v) && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(v[k]));

type Shape = Record<string, (v: unknown) => boolean>;
const matches = (v: Record<string, unknown>, shape: Shape) => Object.entries(shape).every(([k, is]) => is(v[k]));

const isText = (v: unknown) => typeof v === 'string';
/** Far past any real pointer or wheel: a number beyond it is not from a hand. */
const PINCH_MAX = 100_000;
const isWithin = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= PINCH_MAX;
const isTokens = (v: unknown) =>
  isRecord(v) && isStringMap(v.all) && isRecord(v.skins) && Object.values(v.skins).every(isStringMap);

const isAnchor = (v: unknown) => isRecord(v) && typeof v.file === 'string' && typeof v.id === 'string';
const isAnchors = (v: unknown) => Array.isArray(v) && v.every(isAnchor);
const isHit = (v: unknown) =>
  v === null || (isRecord(v) && isAnchor(v) && Number.isFinite(v.fx) && Number.isFinite(v.fy));

const STYLES_MAX = 20;
const isStyles = (v: unknown) =>
  isStringMap(v) && Object.keys(v).length <= STYLES_MAX && Object.values(v).every((s) => s.length <= TEXT_MAX);
/** An element's parent comes before it in the list. */
const isMeasured = (v: unknown, at: number) =>
  isRecord(v) &&
  isAnchor(v) &&
  Number.isInteger(v.copy) &&
  (v.parent === null || (Number.isInteger(v.parent) && Number(v.parent) >= 0 && Number(v.parent) < at)) &&
  isRect(v.rect) &&
  isStyles(v.styles);

const isShort = (v: unknown) => typeof v === 'string' && v.length <= TEXT_MAX;
const oneOf = (list: readonly string[]) => (v: unknown) => typeof v === 'string' && list.includes(v);
const FINDING: Shape = {
  check: oneOf(CHECKS),
  rule: isShort,
  severity: oneOf(SEVERITIES),
  anchor: (v) => v === null || isAnchor(v),
  message: isShort,
  found: isShort,
  count: Number.isInteger,
};
const isFindings = (v: unknown) =>
  Array.isArray(v) && v.length <= FINDINGS_MAX && v.every((f) => isRecord(f) && matches(f, FINDING));

const isCount = (v: unknown) => Number.isInteger(v) && Number(v) >= 0;
const isFew = (v: unknown) => Array.isArray(v) && v.length <= 2 && v.every(isAnchor);
const WANTED: Shape = { rule: oneOf(RULES), anchors: isFew };
const isSplit = (v: unknown) => v === null || (isStrings(v) && v.length <= TEXT_MAX && v.every(isShort));
const PART: Shape = { text: isShort, box: (v) => v === null || oneOf(BOXES)(v), lines: isCount, split: isSplit };
const LOOKED: Shape = {
  ...WANTED,
  level: oneOf(LEVELS),
  message: isShort,
  happens: isShort,
  row: (v) => v === null || isCount(v),
  copy: isCount,
  part: (v) => v === null || (isRecord(v) && matches(v, PART)),
  count: isCount,
};
const EXPLAINED: Shape = {
  ...LOOKED,
  cause: (v) => v === null || isShort(v),
  fix: (v) => v === null || (typeof v === 'string' && v.length <= CSS_MAX),
};
const isListOf = (shape: Shape, max: number) => (v: unknown) =>
  Array.isArray(v) && v.length <= max && v.every((f) => isRecord(f) && matches(f, shape));

const SHARED: Shape = {
  tokens: isTokens,
  css: isText,
  schema: isRecord,
  components: isStringMap,
};

const isSharedRef = (v: unknown) =>
  isRecord(v) &&
  Number.isInteger(v.id) &&
  (v.content === undefined || (isRecord(v.content) && matches(v.content, SHARED)));

const PAGE: Shape = {
  key: Number.isInteger,
  skin: isText,
  screen: isText,
  screenPath: isText,
  fixture: isRecord,
  open: isStringOrNull,
  state: (v) => v === undefined || typeof v === 'string',
  run: (v) => typeof v === 'boolean',
  opens: isStrings,
  pin: (v) => v === undefined || typeof v === 'boolean',
  inspect: (v) => v === undefined || typeof v === 'boolean',
  still: (v) => v === undefined || typeof v === 'boolean',
  conditions: (v) => v === undefined || (Array.isArray(v) && v.every(oneOf(CONDITIONS))),
};

const COMMANDS: Record<ToFrame['type'], Shape> = {
  ...PART_COMMANDS,
  load: { payload: (v) => isRecord(v) && matches(v, PAGE), shared: isSharedRef },
  rects: { key: Number.isInteger, anchors: isAnchors },
  elements: { key: Number.isInteger },
  reveal: { key: Number.isInteger, anchor: isAnchor },
  measure: { key: Number.isInteger, width: Number.isInteger, look: (v) => typeof v === 'string' },
  check: { key: Number.isInteger, width: Number.isInteger, colourOnly: (v) => typeof v === 'boolean' },
  look: { key: Number.isInteger, width: Number.isInteger },
  explain: { key: Number.isInteger, width: Number.isInteger, wanted: isListOf(WANTED, WANTED_MAX) },
};

export function parseToFrame(data: unknown): ToFrame | undefined {
  if (!isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(COMMANDS, data.type)) return undefined;
  return matches(data, COMMANDS[data.type as ToFrame['type']]) ? (data as ToFrame) : undefined;
}

const ANSWERS: Record<FromFrame['type'], Shape> = {
  ...PART_ANSWERS,
  ready: {},
  result: {
    key: Number.isInteger,
    ok: (v) => typeof v === 'boolean',
    reason: isStringOrNull,
    ms: Number.isFinite,
  },
  unshared: { key: Number.isInteger },
  opened: { key: Number.isInteger, id: isStringOrNull },
  rects: {
    key: Number.isInteger,
    rects: (v) => isRecord(v) && Object.values(v).every((list) => Array.isArray(list) && list.every(isRect)),
  },
  elements: { key: Number.isInteger, anchors: isAnchors },
  picked: { key: Number.isInteger, hit: isHit },
  measured: {
    key: Number.isInteger,
    look: (v) => typeof v === 'string',
    elements: (v) => Array.isArray(v) && v.length <= MEASURED_MAX && v.every(isMeasured),
  },
  moved: { key: Number.isInteger },
  wheel: { delta: isWithin, mode: (v) => v === 0 || v === 1 || v === 2, x: isWithin, y: isWithin },
  gesture: {
    start: (v) => typeof v === 'boolean',
    scale: (v) => isWithin(v) && Number(v) > 0,
    x: isWithin,
    y: isWithin,
  },
  checked: { key: Number.isInteger, reason: isStringOrNull, findings: isFindings, dropped: Number.isInteger },
  looked: {
    key: Number.isInteger,
    reason: isStringOrNull,
    findings: isListOf(LOOKED, FINDINGS_MAX),
    dropped: Number.isInteger,
  },
  explained: { key: Number.isInteger, reason: isStringOrNull, findings: isListOf(EXPLAINED, WANTED_MAX) },
};

export function parseFromFrame(data: unknown): FromFrame | undefined {
  if (!isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(ANSWERS, data.type)) return undefined;
  return matches(data, ANSWERS[data.type as FromFrame['type']]) ? (data as FromFrame) : undefined;
}
