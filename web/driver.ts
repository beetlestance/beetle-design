import { Eyes, type Size } from './src/features/design/changed/eyes.js';
import type { LoadPayload, Shared, Page, Revealed } from './frame/protocol.js';
let frame: Eyes;
let source: string;
let scrolled = false;
export function start(html: string) {
  source = html;
  document.body.style.cssText = 'margin:0;overflow:hidden';
  frame = new Eyes(html);
}
// Each side and the preview have separate immutable inputs.
const shared = new Map<string, Shared>();
export async function draw(side: string, payload: Omit<LoadPayload, 'key'> | Omit<Page, 'key'>, size: Size) {
  // Revealing a comment can move nested scroll containers. Reset before
  // the next drawing so no comparison inherits that scroll position.
  if (scrolled) {
    frame.close();
    frame = new Eyes(source);
    scrolled = false;
  }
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

export async function focus(anchor: Revealed) {
  const marks = await frame.focus(anchor);
  scrolled = marks.scrolled;
  return { ...marks, width: innerWidth, height: innerHeight };
}
