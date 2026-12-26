/* Inside the preview's sandboxed frame: draws what the page around it asks for, and says which element a
   press opened. A page opened from disk has no origin to name, so each side knows the other by its window. */
import { openTarget, triggered } from '../frame/address.js';
import type { LoadPayload } from '../frame/protocol.js';
import { render } from '../frame/render.js';
import { calm, still } from '../frame/still.js';
import { moveIn } from '../frame/transition.js';
import type { FromPreviewFrame } from './messages.js';

let shown: LoadPayload | undefined;
const say = (message: FromPreviewFrame) => window.parent.postMessage(message, '*');

calm();

window.addEventListener('message', (event) => {
  if (event.source !== window.parent) return;
  const next = event.data as LoadPayload;
  const moves = shown && (shown.screenPath !== next.screenPath || shown.state !== next.state);
  shown = next;
  moveIn(moves ? next.move : undefined, () => shown === next && draw(next));
});

function draw(page: LoadPayload) {
  const motion = still(false);
  const problem = render(page);
  motion.held();
  window.scrollTo(0, 0);
  say({ type: 'drawn', key: page.key, problem });
}

/** A trigger opens its element; a press outside what is open closes it. */
function pressed(target: Element, { open, opens, screenPath }: LoadPayload) {
  const trigger = target.closest('[data-go], [data-opens]');
  const to = trigger?.getAttribute('data-go');
  if (trigger && to != null) return say({ type: 'go', to, move: trigger.getAttribute('data-move') });
  const found = trigger && triggered(document.body, screenPath, trigger, opens);
  if (found) say({ type: 'open', id: found.name === open ? null : found.name });
  else if (open !== null && !openTarget(document.body, screenPath, open)?.contains(target))
    say({ type: 'open', id: null });
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  // A design's links never leave the frame.
  if (event.target.closest('a, area')) event.preventDefault();
  if (shown) pressed(event.target, shown);
});
document.addEventListener('auxclick', (event) => event.preventDefault());
document.addEventListener('submit', (event) => event.preventDefault());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && shown?.open) say({ type: 'open', id: null });
});
say({ type: 'ready' });
