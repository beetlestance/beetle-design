import { isRecord, isWithin } from './shapes.js';

export type LoadResult = {
  bd: 1;
  type: 'result';
  key: number;
  ok: boolean;
  reason: string | null;
  ms: number;
  took?: Record<string, number>;
};

export const isLoadTime = (v: unknown) =>
  v === undefined ||
  (isRecord(v) &&
    Object.keys(v).length <= 16 &&
    Object.entries(v).every(([key, ms]) => /^[a-zA-Z]{1,24}$/.test(key) && isWithin(ms) && Number(ms) >= 0));

/** Time since the last lap, put on a name. */
export function laps() {
  const took: Record<string, number> = {};
  let last = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    took[name] = (took[name] ?? 0) + now - last;
    last = now;
  };
  return { took, lap };
}
