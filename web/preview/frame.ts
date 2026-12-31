/* Inside the preview's sandboxed frame: draws what the page around it asks for, and says what was
   pressed. A page opened from disk has no origin to name, so each side knows the other by its window. */
import { statesOn } from '../frame/play-protocol.js';
import { openTarget } from '../frame/address.js';
import { clickedPress, pickedPress } from '../frame/press.js';
import type { LoadPayload } from '../frame/protocol.js';
import { render } from '../frame/render.js';
import { keepScrolled } from '../frame/scrolled.js';
import { calm, still } from '../frame/still.js';
import { moveIn } from '../frame/transition.js';
import type { FromPreviewFrame } from './messages.js';

let shown: LoadPayload | undefined;
const say = (message: FromPreviewFrame) => window.parent.postMessage(message, '*');

calm();

window.addEventListener('message', (event) => {
  if (event.source !== window.parent) return;
  const next = event.data as LoadPayload;
  const moves = shown && (shown.screenPath !== next.screenPath || String(statesOn(shown)) !== String(statesOn(next)));
  const stays = shown?.screenPath === next.screenPath;
  shown = next;
  moveIn(moves ? next.move : undefined, () => shown === next && draw(next, stays ? keepScrolled() : undefined));
});

function draw(page: LoadPayload, kept?: () => void) {
  const motion = still(false);
  const problem = render(page);
  motion.held();
  if (kept) kept();
  else window.scrollTo(0, 0);
  say({ type: 'drawn', key: page.key, problem });
}

/** A control says what was pressed; a press on anything else, outside what is open, closes it. */
function pressed(target: Element, { open, screenPath }: LoadPayload) {
  const press = clickedPress(target);
  if (press != null) return say({ type: 'press', press });
  if (open !== null && !openTarget(document.body, screenPath, open)?.contains(target)) say({ type: 'close' });
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  // A design's links never leave the frame.
  if (event.target.closest('a, area')) event.preventDefault();
  if (shown) pressed(event.target, shown);
});
document.addEventListener('change', (event) => {
  const press = pickedPress(event.target);
  if (press) say({ type: 'press', press });
});
document.addEventListener('auxclick', (event) => event.preventDefault());
document.addEventListener('submit', (event) => event.preventDefault());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && shown?.open) say({ type: 'close' });
});
say({ type: 'ready' });
