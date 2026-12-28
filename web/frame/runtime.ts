/* The live frame's one script. */
import { listen, shown } from './listen.js';
import { parseToFrame, type FromFrame } from './protocol.js';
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

listen();
