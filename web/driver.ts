import { Eyes, type Size } from './src/features/design/changed/eyes.js';
import type { LoadPayload, Shared, Page } from './frame/protocol.js';
let frame: Eyes;
export function start(html: string) {
  document.body.style.cssText = 'margin:0;overflow:hidden';
  frame = new Eyes(html);
}
// A page is scoped to exactly one immutable version pair.
const shared = new Map<string, Shared>();
export async function draw(side: string, payload: Omit<LoadPayload, 'key'> | Omit<Page, 'key'>, size: Size) {
  if ('components' in payload) {
    const { css, components, schema, tokens } = payload;
    shared.set(side, { css, components, schema, tokens });
  }
  const base = shared.get(side);
  if (!base) throw new Error('Missing version inputs');
  const reason = await frame.load({ ...base, ...payload }, size);
  if (reason !== null) throw new Error('Page failed to load');
  return frame.see(size);
}
