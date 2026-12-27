import { digest } from './images.js';
import { surfaceKey, type Session } from './surface.js';

export function measurementKey(
  session: Session,
  stamp: string,
  state: string,
  payload: object,
  size: { width: number; height: number },
) {
  return digest(JSON.stringify([stamp, state, session.setup, surfaceKey(payload, size)]));
}

// The sweep and viewers can request the same job before the backend has
// received its batch. Keep only compact answers, never payloads or screens.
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
