import type { Unit } from '../../web/renderer.js';
import type { DesignPreviewRequest } from '@beetle-design/contracts';
import { type archive, digest } from './images.js';
import type { chrome } from './chrome.js';
import { clocked } from './meter.js';

export type Session = {
  variant: boolean;
  browser: Pick<Awaited<ReturnType<typeof chrome>>, 'draw' | 'capture'> &
    Pick<Awaited<ReturnType<typeof chrome>>['current'], 'inspect' | 'read' | 'focus'>;
  setup: string;
  images: ReturnType<typeof archive>;
  signal: AbortSignal;
  exclusive: <T>(task: () => Promise<T>) => Promise<T>;
};

export function surface(
  session: Session,
  payload: object,
  { width, height }: { width: number; height: number },
  side: 'from' | 'to' | 'preview' | 'analysis',
  key = clocked('payload', () => surfaceKey(payload, { width, height })),
) {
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

// The stylesheet and screen markup are strings, so the object cache misses
// them. Each parsed design is immutable. Keep only its digests, never the text.
const texts = new WeakMap<object, Map<string, string>>();
function fieldHash(name: string, value: unknown, at?: Unit['to']) {
  if (!at) return inputHash(value);
  const { design, screen } = at;
  const css = name === 'css' && value === design.css;
  if (!css && !(name === 'screen' && value === design.html[screen.id])) return inputHash(value);
  const fields = texts.get(design) ?? new Map<string, string>();
  texts.set(design, fields);
  const key = css ? 'css' : 'screen/' + screen.id;
  const hash = fields.get(key) ?? inputHash(value);
  fields.set(key, hash);
  return hash;
}

export function surfaceKey(payload: object, { width, height }: { width: number; height: number }, at?: Unit['to']) {
  return JSON.stringify([
    width,
    height,
    Object.entries(payload).map(([name, value]) => [name, fieldHash(name, value, at)]),
  ]);
}
