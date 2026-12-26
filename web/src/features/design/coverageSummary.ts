import { FRAMES, RUN } from './frames.js';
import { shelfOf } from './remembered.js';

/** A completed pass is reusable for the exact version and runtime only. */
const counts = shelfOf<number>(
  'beetle-design.coverage.1',
  (v): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0,
  200,
);
const key = (version: string) => [RUN, FRAMES.check, version].join('|');
export const knownFailures = (version: string) => counts.get(key(version));
export const rememberFailures = (version: string, count: number) => counts.put(key(version), count);
