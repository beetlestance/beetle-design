/* What a press does in a page that runs: a link goes, a trigger toggles its element, a press outside
   what is open closes it, and the viewer is told of one that did nothing. */
import { triggered } from './address.js';
import type { FromFrame, LoadPayload } from './protocol.js';

type Say = (message: FromFrame) => void;

const openElements = () => [...document.querySelectorAll('[data-open]')];

export function closeAll(): boolean {
  const open = openElements();
  for (const el of open) el.removeAttribute('data-open');
  return open.length > 0;
}

function toggle({ element, name }: { element: Element; name: string }, at: LoadPayload, say: Say) {
  const on = !element.hasAttribute('data-open');
  closeAll();
  if (on) element.setAttribute('data-open', '');
  say({ bd: 1, type: 'opened', key: at.key, id: on ? name : null });
}

/** What takes a press by itself, with nothing for the design to say. */
const OWN_PRESS = 'input, textarea, select, label, summary, [contenteditable]';

/** The nearer of a link and a trigger counts. */
export function follow(target: Element, at: LoadPayload, say: Say) {
  const trigger = target.closest('[data-go], [data-opens]');
  const to = trigger?.getAttribute('data-go');
  if (trigger && to != null) {
    const move = trigger.getAttribute('data-move');
    return say({ bd: 1, type: 'went', key: at.key, to, move });
  }
  const found = trigger && triggered(document.body, at.screenPath, trigger, at.opens);
  if (found) toggle(found, at, say);
  else if (!target.closest('[data-open]') && closeAll()) say({ bd: 1, type: 'opened', key: at.key, id: null });
  else if (!target.closest(OWN_PRESS)) say({ bd: 1, type: 'nowhere', key: at.key });
}
