import { randomBytes } from 'node:crypto';
import type { Runtime } from '../ports/runtime.js';

/** The real clock, random ids and the error log; tests pass their own. */
export const systemRuntime: Runtime = {
  now: () => new Date(),
  newId: () => randomBytes(16).toString('hex'),
  report: (context, error) => console.error(`${context}:`, error),
};
