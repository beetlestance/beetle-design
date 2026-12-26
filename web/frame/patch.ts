/* A load that differs from the page on screen only in bound text changes that text where it is, and
   a thumbnail's that differs only in state, what is open or theme is shown so in place. Anything
   else, or any doubt that the page is still as it was drawn, is left to a new drawing,
   which must give the same page. */
import type { LoadPayload } from './protocol.js';
import { contentOf, restate, type ByState, type Read } from './render.js';
import { hold } from './still.js';

/** Someone used the page since it was drawn: a box ticked, something typed or opened. */
let used = false;

export function watchHands() {
  for (const type of ['pointerdown', 'keydown', 'click', 'input', 'change'])
    document.addEventListener(type, () => (used = true), true);
}

/** The inputs whose value is only the text in them. */
const TEXT_INPUTS = /^(text|search|email|url|tel|password)$/;

const samePage = (a: LoadPayload, b: LoadPayload) =>
  (['screen', 'screenPath', 'run', 'pin', 'still', 'glance'] as const).every((k) => a[k] === b[k]) &&
  a.opens.join('\n') === b.opens.join('\n') &&
  String(a.conditions ?? '') === String(b.conditions ?? '');

const sameLook = (a: LoadPayload, b: LoadPayload) =>
  samePage(a, b) && (['skin', 'open', 'state'] as const).every((k) => a[k] === b[k]);

/** Something on the page is moving or has moved, so it would not start again as a new one would. */
const moves = () =>
  document.getAnimations().length > 0 ||
  document.querySelector('animate, animateMotion, animateTransform, set') !== null;

const scrolled = () =>
  window.scrollX !== 0 ||
  window.scrollY !== 0 ||
  [...document.body.querySelectorAll('*')].some((el) => el.scrollTop !== 0 || el.scrollLeft !== 0);

const untouched = () => !used && document.activeElement === document.body && !scrolled();

const asDrawn = () => untouched() && !moves();

type Change = () => void;

const textOf = ({ how }: Read, value: unknown) => String(how === 'value' ? (value ?? '') : value);

/** Writes new text where the old was; null where that is not the same as drawing it. */
function writing({ el, how }: Read, text: string): Change | null {
  // A list's options decide what it shows.
  if (how === 'text') return el.closest('select, option') ? null : () => (el.textContent = text);
  const field = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TEXT_INPUTS.test(el.type));
  return field ? () => (el.value = text) : null;
}

/** The change one read asks for: none, a change in place, or null when only a new drawing will do. */
function changeFor(next: LoadPayload, read: Read): Change | 'same' | null {
  const now = contentOf(next, read.key, read.at);
  if (read.how === 'shape') return JSON.stringify(now) === JSON.stringify(read.value) ? 'same' : null;
  // A key that is gone is an error the drawing says.
  if (read.how === 'text' && now === undefined) return null;
  const text = textOf(read, now);
  return text === textOf(read, read.value) ? 'same' : writing(read, text);
}

/** Makes the page drawn for `last` into the one `next` asks for, and says whether it did. Both
    name the same shared content, and `reads` is what the drawing read. */
export function patch(last: LoadPayload, next: LoadPayload, reads: Read[]): boolean {
  if (!sameLook(last, next) || !asDrawn()) return false;
  const changes: Change[] = [];
  for (const read of reads) {
    const change = changeFor(next, read);
    if (change === null) return false;
    if (change !== 'same') changes.push(change);
  }
  for (const change of changes) change();
  // A style that animates on what the text now is: a new drawing starts it as it should.
  if (moves()) return false;
  // Later changes are told from what was read last.
  for (const read of reads) read.value = contentOf(next, read.key, read.at);
  return true;
}

/** Only a page that is looked at and nothing else, drawn as written. */
const thumbnail = (p: LoadPayload) => p.still === true && !p.run && !p.pin && !p.inspect && !p.conditions?.length;

const same = (next: LoadPayload, { key, at, value }: Read) =>
  JSON.stringify(contentOf(next, key, at)) === JSON.stringify(value);

/** Shows the thumbnail drawn for `last` in the state and theme `next` asks for, and says whether it
    did; its content must be the same. Both name the same shared content. */
export function rebind(last: LoadPayload, next: LoadPayload, drawn: { reads: Read[]; byState: ByState | null }) {
  const { reads, byState } = drawn;
  if (!byState || !thumbnail(next) || !samePage(last, next) || !untouched()) return false;
  if (byState.partial && (next.state !== last.state || next.open !== last.open)) return false;
  if (!reads.every((read) => same(next, read))) return false;
  document.documentElement.setAttribute('data-skin', next.skin);
  if (!restate(next, byState)) return false;
  // What the change set moving is shown ended, as on a page just drawn.
  hold();
  return true;
}

/** A page just drawn has not been used. */
export function drawnAnew() {
  used = false;
}
