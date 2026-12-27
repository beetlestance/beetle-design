import type { DesignPreviewRequest } from '@beetle-design/contracts';
import { type archive, digest } from './images.js';
import type { chrome } from './chrome.js';
import { clocked } from './meter.js';

export type Session = {
  variant: boolean;
  browser: Pick<Awaited<ReturnType<typeof chrome>>, 'draw' | 'capture'> &
    Pick<Awaited<ReturnType<typeof chrome>>['current'], 'inspect' | 'focus'>;
  setup: string;
  images: ReturnType<typeof archive>;
  signal: AbortSignal;
  exclusive: <T>(task: () => Promise<T>) => Promise<T>;
};

export function surface(
  session: Session,
  payload: object,
  { width, height }: { width: number; height: number },
  side: 'from' | 'to' | 'preview',
) {
  const key = clocked('payload', () => surfaceKey(payload, { width, height }));
  const draw = () => session.browser.draw(side, payload, { width, height });
  return session.images.image(key, session.setup, draw, () => session.browser.capture(side));
}

// Reuse identical frame inputs, including across different screen hashes.
// Keep every CSS rule, opening target, state selector, component and fixture.
// The large dictionaries are immutable and shared across a version's pages.
const hashes = new WeakMap<object, string>();
function inputHash(value: unknown) {
  if (value === null || typeof value !== 'object') return digest(JSON.stringify(value));
  const hash = hashes.get(value) ?? digest(JSON.stringify(value));
  hashes.set(value, hash);
  return hash;
}

// Addresses are for preview reads only. Comparisons always derive the full payload key.
export function address(session: Session, version: string, q: Omit<DesignPreviewRequest, 'width'>) {
  return digest(
    JSON.stringify([
      session.setup,
      version,
      q.direction,
      q.screen,
      q.state,
      q.profile,
      q.skin,
      q.viewport,
      q.file,
      q.element,
      q.row,
    ]),
  );
}

export function surfaceKey(payload: object, { width, height }: { width: number; height: number }) {
  return JSON.stringify([width, height, Object.entries(payload).map(([name, value]) => [name, inputHash(value)])]);
}
