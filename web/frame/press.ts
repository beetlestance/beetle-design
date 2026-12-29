/* What a press does in a page that runs: the viewer is told what was pressed, a press outside what is
   open closes it, and the viewer is told of one that did nothing. */
import type { FromFrame, LoadPayload } from './protocol.js';

type Say = (message: FromFrame) => void;

const openElements = () => [...document.querySelectorAll('[data-open]')];

export function closeAll(): boolean {
  const open = openElements();
  for (const el of open) el.removeAttribute('data-open');
  return open.length > 0;
}

/** What takes a press by itself, with nothing for the design to say. */
const OWN_PRESS = 'input, textarea, select, label, summary, [contenteditable]';

export function follow(target: Element, at: LoadPayload, say: Say) {
  const press = target.closest('[data-press]')?.getAttribute('data-press');
  if (press) say({ bd: 1, type: 'went', key: at.key, press });
  else if (!target.closest('[data-open]') && closeAll()) say({ bd: 1, type: 'opened', key: at.key, id: null });
  else if (!target.closest(OWN_PRESS)) say({ bd: 1, type: 'nowhere', key: at.key });
}
