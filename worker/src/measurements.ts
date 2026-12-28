import { digest } from './images.js';
import type { Session } from './surface.js';

export function measurementKey(session: Session, stamp: string, state: string, inputs: string) {
  return digest(JSON.stringify([stamp, state, session.setup, inputs]));
}

// Keep only compact baseline findings and rectangles, never payloads or screens.
export function measurements(limit: number) {
  const saved = new Map<string, string>();
  let bytes = 0;
  function put(key: string, value: object) {
    const body = JSON.stringify(value);
    if (2 * body.length + 256 > limit) return;
    bytes += 2 * (body.length - (saved.get(key)?.length ?? 0)) + (saved.has(key) ? 0 : 256);
    saved.set(key, body);
    while (bytes > limit) {
      const oldest = saved.keys().next().value!;
      bytes -= 2 * saved.get(oldest)!.length + 256;
      saved.delete(oldest);
    }
  }
  return { put, get: (key: string) => saved.get(key) };
}
