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
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ToFrame =
  { bd: 1; type: 'load'; payload: LoadPayload } | { bd: 1; type: 'rects'; key: number; ids: string[] };

export type FromFrame =
  | { bd: 1; type: 'ready' }
  | { bd: 1; type: 'result'; key: number; ok: boolean; reason: string | null; ms: number }
  | { bd: 1; type: 'opened'; key: number; id: string | null }
  | { bd: 1; type: 'rects'; key: number; rects: Record<string, Rect> };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const isStringMap = (v: unknown): v is Record<string, string> =>
  isRecord(v) && Object.values(v).every((s) => typeof s === 'string');
const isStringOrNull = (v: unknown) => v === null || typeof v === 'string';
const isRect = (v: unknown) => isRecord(v) && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(v[k]));

type Shape = Record<string, (v: unknown) => boolean>;
const matches = (v: Record<string, unknown>, shape: Shape) => Object.entries(shape).every(([k, is]) => is(v[k]));

const isText = (v: unknown) => typeof v === 'string';
const isTokens = (v: unknown) =>
  isRecord(v) && isStringMap(v.all) && isRecord(v.skins) && Object.values(v.skins).every(isStringMap);

const PAYLOAD: Shape = {
  key: Number.isInteger,
  skin: isText,
  tokens: isTokens,
  css: isText,
  schema: isRecord,
  components: isStringMap,
  screen: isText,
  screenPath: isText,
  fixture: isRecord,
  open: isStringOrNull,
  run: (v) => typeof v === 'boolean',
  opens: isStrings,
};

export function parseToFrame(data: unknown): ToFrame | undefined {
  if (!isRecord(data) || data.bd !== 1) return undefined;
  const load = data.type === 'load' && isRecord(data.payload) && matches(data.payload, PAYLOAD);
  const rects = data.type === 'rects' && Number.isInteger(data.key) && isStrings(data.ids);
  return load || rects ? (data as ToFrame) : undefined;
}

const ANSWERS: Record<FromFrame['type'], Shape> = {
  ready: {},
  result: {
    key: Number.isInteger,
    ok: (v) => typeof v === 'boolean',
    reason: isStringOrNull,
    ms: Number.isFinite,
  },
  opened: { key: Number.isInteger, id: isStringOrNull },
  rects: { key: Number.isInteger, rects: (v) => isRecord(v) && Object.values(v).every(isRect) },
};

export function parseFromFrame(data: unknown): FromFrame | undefined {
  if (!isRecord(data) || data.bd !== 1 || typeof data.type !== 'string') return undefined;
  if (!Object.hasOwn(ANSWERS, data.type)) return undefined;
  return matches(data, ANSWERS[data.type as FromFrame['type']]) ? (data as FromFrame) : undefined;
}
