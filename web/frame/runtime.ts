/* The one script a design page runs, inside the viewer's sandboxed frame (opaque origin). The
   viewer posts what to draw; the runtime draws it and answers. A new load re-renders in place.
   In Run mode a [data-opens="id"] element toggles the element with that data-id, Escape or a
   click outside closes it, and the viewer is told so it can follow the state. */
import { elementsShown, hitAt, rectsOf } from './marks.js';
import { parseToFrame, type FromFrame, type LoadPayload, type ToFrame } from './protocol.js';
import { byId, render } from './render.js';

let shown: LoadPayload | undefined;

const say = (message: FromFrame) => window.parent.postMessage(message, window.location.origin);

const openElements = () => [...document.querySelectorAll('[data-open]')];

function closeAll(): boolean {
  const open = openElements();
  for (const el of open) el.removeAttribute('data-open');
  return open.length > 0;
}

const told = (id: string | null) => say({ bd: 1, type: 'opened', key: shown?.key ?? 0, id });

function toggle(id: string) {
  const el = byId(id);
  if (!el) return;
  const on = !el.hasAttribute('data-open');
  closeAll();
  if (on) el.setAttribute('data-open', '');
  told(on ? id : null);
}

/** Run mode's click: a trigger toggles its element, a press outside what is open closes it. */
function follow(target: Element, opens: string[]) {
  const trigger = target.closest('[data-opens]')?.getAttribute('data-opens');
  if (trigger && opens.includes(trigger)) toggle(trigger);
  else if (!target.closest('[data-open]') && closeAll()) told(null);
}

function onClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  // A design's links never leave the frame.
  if (target.closest('a, area')) event.preventDefault();
  if (shown?.run) follow(target, shown.opens);
  else if (shown?.pin) picked(shown, target, event);
}

function picked(at: LoadPayload, target: Element, event: MouseEvent) {
  const hit = hitAt(at.screenPath, target, event.clientX, event.clientY);
  say({ bd: 1, type: 'picked', key: at.key, hit });
}

function load(payload: LoadPayload) {
  const began = performance.now();
  const scroll = shown?.screenPath === payload.screenPath ? window.scrollY : 0;
  shown = payload;
  const reason = render(payload);
  window.scrollTo(0, scroll);
  document.documentElement.style.cursor = payload.pin ? 'crosshair' : '';
  const ms = Math.round(performance.now() - began);
  say({ bd: 1, type: 'result', key: payload.key, ok: reason === null, reason, ms });
}

function heard(message: ToFrame) {
  if (message.type === 'load') return load(message.payload);
  const path = shown?.screenPath ?? '';
  if (message.type === 'rects') say({ bd: 1, type: 'rects', key: message.key, rects: rectsOf(path, message.anchors) });
  else say({ bd: 1, type: 'elements', key: message.key, anchors: elementsShown(path) });
}

/** At most one `moved` per frame drawn. */
let moving = false;
function moved() {
  if (moving) return;
  moving = true;
  requestAnimationFrame(() => {
    moving = false;
    say({ bd: 1, type: 'moved', key: shown?.key ?? 0 });
  });
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return;
  const message = parseToFrame(event.data);
  if (message) heard(message);
});
window.addEventListener('resize', moved);
document.addEventListener('scroll', moved, true);
document.addEventListener('transitionend', moved);
document.addEventListener('click', onClick);
document.addEventListener('auxclick', (event) => event.preventDefault());
document.addEventListener('submit', (event) => event.preventDefault());
document.addEventListener('keydown', (event) => {
  if (!shown?.run || event.key !== 'Escape') return;
  closeAll();
  told(null);
});
say({ bd: 1, type: 'ready' });
