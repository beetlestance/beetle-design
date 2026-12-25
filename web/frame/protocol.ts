/* The messages between the viewer and the design frame, checked on both sides: the frame is an
   opaque-origin sandbox running a design's markup, so neither side trusts the other's shape. */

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
  /** The data-id the state's start condition opens; null for a state without one. */
  open: string | null;
  /** Run mode: `data-opens` triggers work. */
  run: boolean;
  /** The data-ids this screen's states open: the only ones a trigger may open. */
  opens: string[];
  /** A press reports the element under it, for a comment's pin. */
  pin?: boolean;
  /** A thumbnail: nothing on it moves. */
  still?: boolean;
}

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

/** A content key whose value was changed; `list` is the list whose rows hold it. */
export interface TriedKey {
  list: string | null;
  key: string;
}

/** Rows one list draws; a longer one is a problem in the design. */
export const ROWS_MAX = 1000;
export const FINDINGS_MAX = 500;
export const TEXT_MAX = 300;

export type ToFrame =
  | { bd: 1; type: 'load'; payload: Page; shared: SharedRef }
  | { bd: 1; type: 'rects'; key: number; anchors: Anchor[] }
  | { bd: 1; type: 'elements'; key: number }
  /** Scrolls the page to an element. */
  | { bd: 1; type: 'reveal'; key: number; anchor: Anchor }
  /** How every element is drawn, once the frame is this wide; `look` comes back with the answer. */
  | { bd: 1; type: 'measure'; key: number; width: number; look: string }
  /** The check page only: check what is drawn, once the frame is this wide. */
  | { bd: 1; type: 'check'; key: number; width: number; colourOnly: boolean }
  /** The check page only: what depends on content, with this key's value changed. */
  | { bd: 1; type: 'try'; key: number; width: number; field: TriedKey };

export type FromFrame =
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
  /** `subject` shows the changed value; null when nothing on screen does. */
  | { bd: 1; type: 'tried'; key: number; reason: string | null; subject: Anchor | null; findings: FrameFinding[] }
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
  run: (v) => typeof v === 'boolean',
  opens: isStrings,
  pin: (v) => v === undefined || typeof v === 'boolean',
  still: (v) => v === undefined || typeof v === 'boolean',
};

const COMMANDS: Record<ToFrame['type'], Shape> = {
  load: { payload: (v) => isRecord(v) && matches(v, PAGE), shared: isSharedRef },
  rects: { key: Number.isInteger, anchors: isAnchors },
  elements: { key: Number.isInteger },
  reveal: { key: Number.isInteger, anchor: isAnchor },
  measure: { key: Number.isInteger, width: Number.isInteger, look: (v) => typeof v === 'string' },
  check: { key: Number.isInteger, width: Number.isInteger, colourOnly: (v) => typeof v === 'boolean' },
  try: {
    key: Number.isInteger,
    width: Number.isInteger,
    field: (v) => isRecord(v) && isStringOrNull(v.list) && typeof v.key === 'string',
  },
};

export function parseToFrame(data: unknown): ToFrame | undefined {
  if (!isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(COMMANDS, data.type)) return undefined;
  return matches(data, COMMANDS[data.type as ToFrame['type']]) ? (data as ToFrame) : undefined;
}

const ANSWERS: Record<FromFrame['type'], Shape> = {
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
  tried: {
    key: Number.isInteger,
    reason: isStringOrNull,
    subject: (v) => v === null || isAnchor(v),
    findings: isFindings,
  },
};

export function parseFromFrame(data: unknown): FromFrame | undefined {
  if (!isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(ANSWERS, data.type)) return undefined;
  return matches(data, ANSWERS[data.type as FromFrame['type']]) ? (data as FromFrame) : undefined;
}
