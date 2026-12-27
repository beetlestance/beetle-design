import { Eyes, type Size } from './src/features/design/changed/eyes.js';
import type { LoadPayload } from './frame/protocol.js';
let frame: Eyes;
export function start(html: string) {
  document.body.style.cssText = 'margin:0;overflow:hidden';
  frame = new Eyes(html);
}
export async function draw(payload: Omit<LoadPayload, 'key'>, size: Size) {
  const reason = await frame.load(payload, size);
  if (reason !== null) throw new Error('Page failed to load');
  return frame.see(size);
}
