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
