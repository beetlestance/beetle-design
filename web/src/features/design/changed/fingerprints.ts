/* One side of a comparison, scoped to this browser. Never store markup, values
   of design fields, fonts, error messages or results from an incomplete draw. */
import { COMPARE_RUN } from '@beetle-design/contracts';
import { hashOf } from '../../../../frame/hash.js';
import { FRAMES, RUN } from '../frames.js';

const STORE = 'beetle-design.drawings.1';
// Development frame URLs have no build identity.
const durable = /\.[0-9a-f]{12}\.html$/.test(FRAMES.live);
const BYTES = 512 * 1024;
const HASH = /^[0-9a-f]{28}$/;
const RECORD = 56;
let saved: Map<string, string> | undefined;
let pending: ReturnType<typeof setTimeout> | undefined;

function read() {
  const map = new Map<string, string>();
  try {
    if (!durable) return map;
    const value = localStorage.getItem(STORE) ?? '';
    if (value.length * 2 > BYTES || value.length % RECORD) return map;
    for (let i = 0; i < value.length; i += RECORD) {
      const key = value.slice(i, i + 28),
        digest = value.slice(i + 28, i + RECORD);
      if (HASH.test(key) && HASH.test(digest)) map.set(key, digest);
    }
  } catch {
    /* Storage is optional. */
  }
  return map;
}

function flush() {
  pending = undefined;
  if (!saved) return;
  try {
    localStorage.setItem(STORE, [...saved].map(([key, digest]) => key + digest).join(''));
  } catch {
    /* Continue with the bounded in-page cache. */
  }
}

export function remember(key: string | undefined, digest: string) {
  if (!key || !HASH.test(digest)) return;
  const map = (saved ??= read());
  map.delete(key);
  map.set(key, digest);
  while (map.size * RECORD * 2 > BYTES) {
    const first = map.keys().next();
    if (first.done) break;
    map.delete(first.value);
  }
  if (durable) pending ??= setTimeout(flush, 500);
}

export const recalled = (key: string | undefined) => key && (saved ??= read()).get(key);

const preferences = [
  'prefers-reduced-motion: reduce',
  'prefers-reduced-transparency: reduce',
  'inverted-colors: inverted',
  'any-pointer: coarse',
  'any-hover: hover',
  'prefers-color-scheme: dark',
  'forced-colors: active',
  'prefers-contrast: more',
  'prefers-contrast: less',
  'pointer: coarse',
  'hover: hover',
  'color-gamut: p3',
].map((q) => matchMedia('(' + q + ')'));

// Probe local font metrics once per stable font set. The measures stay here.
let metrics: string | undefined;
function fontStamp() {
  if (metrics !== undefined) return metrics;
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return;
  const sample = 'Agj 09 MW Il … 日本語';
  const widths = ['system-ui', 'sans-serif', 'serif', 'monospace', 'Arial', 'Helvetica'].map((family) => {
    context.font = '17px ' + family;
    const m = context.measureText(sample);
    return [m.width, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent];
  });
  return (metrics = hashOf(JSON.stringify(widths)));
}

for (const event of ['loading', 'loadingdone', 'loadingerror'])
  document.fonts?.addEventListener(event, () => {
    metrics = undefined;
  });

export function drawingKey(project: string, side: string) {
  if (document.fonts?.status !== 'loaded') return;
  const fonts = fontStamp();
  if (!fonts) return;
  return hashOf(
    JSON.stringify([
      COMPARE_RUN,
      RUN,
      FRAMES.live,
      navigator.userAgent,
      navigator.platform,
      navigator.languages,
      devicePixelRatio,
      screen.colorDepth,
      screen.width,
      screen.height,
      preferences.map((q) => q.matches),
      fonts,
      project,
      side,
    ]),
  );
}

function recent(slot: string, key: string) {
  try {
    const item = localStorage.getItem(slot);
    if (!item?.startsWith(key)) return;
    const hash = item.slice(28);
    if (HASH.test(hash)) return hash;
  } catch {
    /* Storage is optional. */
  }
  return undefined;
}

// A small handoff between tabs. The normal cache is flushed in batches, so
// another tab waking on a lock could otherwise miss a just-finished drawing.
// Collisions evict only, the complete key must match.
export async function coordinated<T extends { hash: string; reason: string | null }>(
  key: string | undefined,
  signal: AbortSignal,
  valid: () => boolean,
  draw: () => Promise<T>,
) {
  if (!durable || !key || !navigator.locks) return draw();
  const slot = STORE + '.recent.' + key.slice(0, 1);
  let entered = false;
  try {
    return await navigator.locks.request('design.draw.' + key, { signal }, async () => {
      entered = true;
      const hash = recent(slot, key);
      if (hash && valid()) return { reason: null, hash };
      const fresh = await draw();
      if (fresh.reason === null && HASH.test(fresh.hash) && valid()) {
        try {
          localStorage.setItem(slot, key + fresh.hash);
        } catch {
          /* optional */
        }
      }
      return fresh;
    });
  } catch (error) {
    if (entered || signal.aborted) throw error;
    return draw();
  }
}
