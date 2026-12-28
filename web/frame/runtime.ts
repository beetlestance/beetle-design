/* The live frame's one script. */
import { listen, shown } from './listen.js';
import { parseToFrame, type FromFrame } from './protocol.js';
import { parsePlayAsked } from './play-protocol.js';
import { bring, presses } from './presses.js';
import { rectsSeen } from './visible.js';

/* Rects are answered here, ahead of the runtime's own answer: with what is seen of each element,
   which the worker's frame has no use for. */
window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return;
  const message = parseToFrame(event.data);
  if (message?.type !== 'rects') return;
  event.stopImmediatePropagation();
  const rects = rectsSeen(shown?.screenPath ?? '', message.anchors);
  const answer: FromFrame = { bd: 1, type: 'rects', key: message.key, rects };
  window.parent.postMessage(answer, window.location.origin);
});

/* Play's questions, which only this frame is asked. */
window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return;
  const asked = parsePlayAsked(event.data);
  if (!asked || !shown?.run || asked.key !== shown.key) return;
  if (asked.type === 'bring') return bring(asked.index);
  const answer: FromFrame = { bd: 1, type: 'presses', key: asked.key, presses: presses(shown) };
  window.parent.postMessage(answer, window.location.origin);
});

listen();
