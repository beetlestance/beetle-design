/* What a message's fields are checked against (protocol.ts, parts-protocol.ts). */
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
export const isStringMap = (v: unknown): v is Record<string, string> =>
  isRecord(v) && Object.values(v).every((s) => typeof s === 'string');
export const isStringOrNull = (v: unknown) => v === null || typeof v === 'string';
export const isRect = (v: unknown) => isRecord(v) && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(v[k]));

export type Shape = Record<string, (v: unknown) => boolean>;
export const matches = (v: Record<string, unknown>, shape: Shape) => Object.entries(shape).every(([k, is]) => is(v[k]));

export const TEXT_MAX = 300;
export const isText = (v: unknown) => typeof v === 'string';
/** Far past any real pointer or wheel: a number beyond it is not from a hand. */
const PINCH_MAX = 100_000;
export const isWithin = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= PINCH_MAX;
export const isTokens = (v: unknown) =>
  isRecord(v) && isStringMap(v.all) && isRecord(v.skins) && Object.values(v.skins).every(isStringMap);

export const isAnchor = (v: unknown) => isRecord(v) && typeof v.file === 'string' && typeof v.id === 'string';
export const isAnchors = (v: unknown) => Array.isArray(v) && v.every(isAnchor);
export const isHit = (v: unknown) =>
  v === null || (isRecord(v) && isAnchor(v) && [v.fx, v.fy, v.row ?? 0].every((n) => Number.isFinite(n)));

const STYLES_MAX = 20;
const isStyles = (v: unknown) =>
  isStringMap(v) && Object.keys(v).length <= STYLES_MAX && Object.values(v).every((s) => s.length <= TEXT_MAX);
/** An element's parent comes before it in the list. */
export const isMeasured = (v: unknown, at: number) =>
  isRecord(v) &&
  isAnchor(v) &&
  Number.isInteger(v.copy) &&
  (v.parent === null || (Number.isInteger(v.parent) && Number(v.parent) >= 0 && Number(v.parent) < at)) &&
  isRect(v.rect) &&
  isStyles(v.styles);

export const isShort = (v: unknown) => typeof v === 'string' && v.length <= TEXT_MAX;
export const oneOf = (list: readonly string[]) => (v: unknown) => typeof v === 'string' && list.includes(v);

export const optionalFlag = (v: unknown) => v === undefined || typeof v === 'boolean';
