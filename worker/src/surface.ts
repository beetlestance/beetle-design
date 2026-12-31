import type { Unit } from '../../web/renderer.js';
import type { DesignPreviewRequest } from '@beetle-design/contracts';
import type { archive } from './images.js';
import { digest } from './digest.js';
import { heldHash, type Held } from './drawn-from.js';
import type { BrowserPage } from './chrome.js';
import type { Want } from './turns.js';
import { clocked } from './meter.js';

export type Session = {
  variant: boolean;
  browser: Pick<BrowserPage, 'draw' | 'capture' | 'inspect' | 'read' | 'focus'>;
  setup: string;
  images: ReturnType<typeof archive>;
  signal: AbortSignal;
  /** Runs a task once this session has a page, which is its own until the task ends. */
  exclusive: <T>(task: () => Promise<T>) => Promise<T>;
};
/** Opens a session of a job. Each has one page at a time: a job opens several to draw side by side. */
export type Open = (want?: Want) => Promise<Session>;

/** What each session's page shows: a page draws both sides of a comparison, one after the other. */
const shows = new WeakMap<Session, object>();

export function surface(
  session: Session,
  payload: Payload,
  { width, height }: { width: number; height: number },
  side: 'from' | 'to' | 'preview' | 'analysis',
  key = clocked('payload', () => surfaceKey(payload, { width, height })),
) {
  const own = {};
  const draw = async () => {
    const hash = await session.browser.draw(side, payload, { width, height });
    shows.set(session, own);
    return hash;
  };
  const capture = async () => {
    if (shows.get(session) !== own) await draw();
    return session.browser.capture();
  };
  return session.images.image(key, session.setup, draw, capture);
}

// Reuse a drawing across versions and screens: its key names only what it can read (drawn-from.ts).
const hashes = new WeakMap<object, string>();
function inputHash(value: unknown) {
  if (value === null || typeof value !== 'object') return digest(JSON.stringify(value));
  const hash = hashes.get(value) ?? digest(JSON.stringify(value));
  hashes.set(value, hash);
  return hash;
}

// Addresses are for preview reads only. Comparisons always derive the key from the payload.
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

// What a drawing reads of its version is the same at every size and theme. Each parsed design is
// immutable. Keep only the digests, never the text.
const held = new WeakMap<object, Map<string, string>>();
function heldOf(payload: Held, at?: Page) {
  if (!at) return heldHash(payload);
  const known = held.get(at.design) ?? new Map<string, string>();
  held.set(at.design, known);
  const key = JSON.stringify([at.screen.id, at.state.id, at.profile]);
  const hash = known.get(key) ?? heldHash(payload);
  known.set(key, hash);
  return hash;
}

export type Page = Unit['to'] & { profile: string };
export type Payload = Held & object;

/** A name for all the tokens, which a check may offer in place of a value. */
export const tokensKey = ({ tokens }: Held) => inputHash(tokens);

/** A name for a drawing: whatever has the same is the same picture. `at` says which page of its
    design it is, when nothing else is laid over that. */
export function surfaceKey(payload: Payload, { width, height }: { width: number; height: number }, at?: Page) {
  const { screen, css, components, schema, fixture, tokens, ...rest } = payload;
  const page = heldOf({ screen, css, components, schema, fixture, tokens }, at);
  return digest(
    JSON.stringify([width, height, page, Object.entries(rest).map(([name, value]) => [name, inputHash(value)])]),
  );
}
