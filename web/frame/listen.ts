/* What a design page runs inside the viewer's sandboxed frame (opaque origin): the live page
   (runtime.ts) and the check page (check.ts), which adds the checks. The viewer posts what to draw;
   the runtime draws it and answers. A new load re-renders in place.
   In Run mode a [data-opens="id"] element toggles the element with that data-id, Escape or a
   click outside closes it, and the viewer is told so it can follow the state. */
import { triggered } from './address.js';
import { applyConditions, clearConditions, refreshConditions } from './conditions.js';
import { detailOf, partsShown, pointedAt } from './inspect.js';
import { elementsShown, hitAt, rectsOf, reveal } from './marks.js';
import { measure } from './measure.js';
import { hashOf } from './hash.js';
import type { Checked } from './findings-protocol.js';
import { picturesReady, seen } from './seen.js';
import {
  parseToFrame,
  type Explained,
  type FromFrame,
  type LoadPayload,
  type LookFinding,
  type ToFrame,
  type Shared,
  type Wanted,
} from './protocol.js';
import { VIEWER_KEYS } from './play-protocol.js';
import { drawnAnew, patch, rebind, watchHands } from './patch.js';
import { draw, type ByState, type Read } from './render.js';
import { calm, fontsReady, hold, settle, still } from './still.js';
import { moveIn } from './transition.js';

let shown: LoadPayload | undefined;
/** The shared content this frame holds (protocol.ts). */
let held: { id: number; content: Shared } | undefined;
/** The page on screen, when it was drawn whole: from which shared content, what it read and what it
    did for its state. */
let drawn: { shared: number; reads: Read[]; byState: ByState | null } | undefined;

const say = (message: FromFrame) => window.parent.postMessage(message, window.location.origin);

const openElements = () => [...document.querySelectorAll('[data-open]')];

function closeAll(): boolean {
  const open = openElements();
  for (const el of open) el.removeAttribute('data-open');
  return open.length > 0;
}

const told = (id: string | null) => say({ bd: 1, type: 'opened', key: shown?.key ?? 0, id });

function toggle({ element, name }: { element: Element; name: string }) {
  const on = !element.hasAttribute('data-open');
  closeAll();
  if (on) element.setAttribute('data-open', '');
  told(on ? name : null);
}

/** Run mode's click: a link goes, a trigger toggles its element, a press outside what is open closes
    it. The nearer of a link and a trigger counts. */
function follow(target: Element, at: LoadPayload) {
  const trigger = target.closest('[data-go], [data-opens]');
  const to = trigger?.getAttribute('data-go');
  if (trigger && to != null) {
    const move = trigger.getAttribute('data-move');
    return say({ bd: 1, type: 'went', key: at.key, to, move });
  }
  const found = trigger && triggered(document.body, at.screenPath, trigger, at.opens);
  if (found) toggle(found);
  else if (!target.closest('[data-open]') && closeAll()) told(null);
}

function onClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  // A design's links never leave the frame.
  if (target.closest('a, area')) event.preventDefault();
  if (shown?.run) follow(target, shown);
  else if (shown?.pin) picked(shown, target, event);
}

/** The part last told under the pointer, so that a move within it says nothing. */
let over = '';

function pointed(at: LoadPayload, target: Element | null, press: boolean) {
  const part = target && pointedAt(at.screenPath, target);
  over = part ? `${part.file}#${part.id} ${part.copy}` : '';
  say({ bd: 1, type: 'pointed', key: at.key, press, part });
}

/** Inspect's pointer: one look per frame drawn, told when it reaches another part. */
function points() {
  let target: Element | null = null;
  let waiting = false;
  const look = () => {
    waiting = false;
    if (!shown?.inspect) return;
    const part = target && pointedAt(shown.screenPath, target);
    // Not kept: it would hold its whole page after the next is drawn.
    const at = target;
    target = null;
    if ((part ? `${part.file}#${part.id} ${part.copy}` : '') !== over) pointed(shown, at, false);
  };
  const to = (next: EventTarget | null) => {
    target = next instanceof Element ? next : null;
    if (waiting || !shown?.inspect) return;
    waiting = true;
    requestAnimationFrame(look);
  };
  document.addEventListener('mousemove', (event) => to(event.target));
  document.documentElement.addEventListener('mouseleave', () => to(null));
  // Not `click`: a disabled control is a part too, and gets none.
  document.addEventListener('pointerup', (event) => {
    if (shown?.inspect && event.button === 0 && event.target instanceof Element) pointed(shown, event.target, true);
  });
  // What was under the pointer has moved from under it.
  document.addEventListener('scroll', () => shown?.inspect && over && pointed(shown, null, false), true);
  // A press on a part must not focus it, or draw it pressed.
  document.addEventListener('mousedown', (event) => shown?.inspect && event.preventDefault());
}

function picked(at: LoadPayload, target: Element, event: MouseEvent) {
  const hit = hitAt(at.screenPath, target, event.clientX, event.clientY);
  say({ bd: 1, type: 'picked', key: at.key, hit });
}

/** The latest page asked for: one that waits to move in is not drawn once another is asked for. */
let wanted = 0;

/** Another screen or state than the one shown, asked for with a motion. */
const movesTo = (next: LoadPayload) =>
  shown && (shown.screenPath !== next.screenPath || shown.open !== next.open || shown.state !== next.state)
    ? next.move
    : undefined;

function load({ payload: page, shared }: Extract<ToFrame, { type: 'load' }>) {
  if (shared.content) held = { id: shared.id, content: shared.content };
  if (held?.id !== shared.id) return unheld(page.key);
  const payload: LoadPayload = { ...held.content, ...page };
  wanted = payload.key;
  moveIn(movesTo(payload), () => wanted === payload.key && show(payload, shared.id), payload.pace);
}

function show(payload: LoadPayload, shared: number) {
  const began = performance.now();
  const reason = changed(payload, shared) ? null : redrawn(payload, shared);
  shown = payload;
  const ms = Math.round(performance.now() - began);
  say({ bd: 1, type: 'result', key: payload.key, ok: reason === null, reason, ms });
}

/** Nothing of an earlier page may stand in for the one asked for. */
function unheld(key: number) {
  shown = undefined;
  drawn = undefined;
  clearConditions();
  document.body.replaceChildren();
  say({ bd: 1, type: 'unshared', key });
}

/** The page on screen was made into the one asked for where it is. */
function changed(payload: LoadPayload, shared: number): boolean {
  if (drawn?.shared !== shared || !shown) return false;
  return patch(shown, payload, drawn.reads) || rebind(shown, payload, drawn);
}

function redrawn(payload: LoadPayload, shared: number): string | null {
  const scroll = shown?.screenPath === payload.screenPath ? window.scrollY : 0;
  const motion = still(payload.still === true);
  // Before the page is drawn again: the body outlives a drawing.
  clearConditions();
  const { reason, reads, byState } = draw(payload);
  applyConditions(payload.conditions);
  motion.held();
  drawnAnew();
  drawn = reason === null ? { shared, reads, byState } : undefined;
  window.scrollTo(0, scroll);
  over = '';
  document.documentElement.style.cursor = payload.pin ? 'crosshair' : payload.inspect ? 'default' : '';
  return reason;
}

/** What the check page adds to the runtime. */
export interface CheckPage {
  check: (payload: LoadPayload, colourOnly: boolean, styles: boolean) => Promise<Checked>;
  looked: (screenPath: string) => { findings: LookFinding[]; dropped: number };
  explain: (screenPath: string, wanted: Wanted[]) => Explained[];
}

/** The viewer resizes the frame and asks at once; the new size arrives here a moment later. */
async function sized(width: number) {
  // Browser zoom may round it a pixel off.
  const deadline = performance.now() + 1000;
  while (Math.abs(window.innerWidth - width) > 1) {
    if (performance.now() >= deadline)
      throw new Error(`the check frame is ${window.innerWidth} px wide, not ${width} px`);
    // Usually the next layout delivers the resize before the polling interval.
    // Keep the timer for browsers that suppress resize events in a hidden frame.
    await new Promise<void>((done) => {
      const finish = () => {
        clearTimeout(timer);
        window.removeEventListener('resize', finish);
        done();
      };
      const timer = setTimeout(finish, 25);
      window.addEventListener('resize', finish);
    });
  }
}

/** The page on screen at the width asked for, with its fonts and with nothing still moving in. */
async function ready(width: number): Promise<LoadPayload> {
  if (!shown) throw new Error('nothing is drawn');
  await sized(width);
  await fontsReady();
  refreshConditions();
  // The checks read the end state, never a moment of a motion.
  hold();
  return shown;
}

type Asked = Extract<ToFrame, { type: 'check' | 'look' | 'explain' }>;

/** The answer to one question about the drawn page; a failure is said, not thrown. */
async function answer(page: CheckPage, message: Asked): Promise<FromFrame> {
  const { key, width } = message;
  const failed = (error: unknown) => `The checks failed: ${String(error)}`;
  if (message.type === 'check')
    return ready(width)
      .then((at) => page.check(at, message.colourOnly, message.styles === true))
      .then((found): FromFrame => ({ bd: 1, type: 'checked', key, reason: null, ...found }))
      .catch((e) => ({ bd: 1, type: 'checked', key, reason: failed(e), findings: [], dropped: 0 }));
  if (message.type === 'look')
    return ready(width)
      .then((at): FromFrame => ({ bd: 1, type: 'looked', key, reason: null, ...page.looked(at.screenPath) }))
      .catch((e) => ({ bd: 1, type: 'looked', key, reason: failed(e), findings: [], dropped: 0 }));
  return ready(width)
    .then((at): FromFrame => {
      const findings = page.explain(at.screenPath, message.wanted);
      return { bd: 1, type: 'explained', key, reason: null, findings };
    })
    .catch((e) => ({ bd: 1, type: 'explained', key, reason: failed(e), findings: [] }));
}

/** Nothing is answered for a page that could not be drawn, or when the frame never gets the width
    asked for: a newer question is on its way. */
async function measured({ key, width, look }: Extract<ToFrame, { type: 'measure' }>) {
  await sized(width);
  if (!shown || !drawn) return;
  settle();
  say({ bd: 1, type: 'measured', key, look, elements: measure(shown.screenPath) });
}

/** What a reader gets of the page, at the width asked for, with its fonts and pictures in and
    nothing still moving. */
async function looking({ key, width }: Extract<ToFrame, { type: 'see' }>) {
  try {
    await ready(width);
    await picturesReady();
    say({ bd: 1, type: 'seen', key, hash: hashOf(seen()) });
  } catch {
    say({ bd: 1, type: 'seen', key, hash: null });
  }
}

/** The checks running now: what arrives meanwhile waits, so the page does not change under them. */
let checking: Promise<void> | undefined;

function heard(message: ToFrame, page: CheckPage | undefined): void {
  if (checking) return void checking.then(() => heard(message, page));
  if (message.type === 'load') return load(message);
  if (message.type === 'check' || message.type === 'look' || message.type === 'explain') {
    if (page)
      checking = answer(page, message)
        .then(say)
        .finally(() => (checking = undefined));
    return;
  }
  if (message.type === 'parts' || message.type === 'details') return inspected(message);
  asked(message);
}

/** Inspect's questions. */
function inspected(message: Extract<ToFrame, { type: 'parts' | 'details' }>) {
  if (!shown) return;
  const { key } = message;
  if (message.type === 'parts') say({ bd: 1, type: 'parts', key, parts: partsShown(shown.screenPath) });
  else say({ bd: 1, type: 'detailed', key, detail: detailOf(shown, message.part) });
}

/** Questions about where elements are and how the page is drawn. */
function asked(message: Extract<ToFrame, { type: 'reveal' | 'rects' | 'elements' | 'measure' | 'see' }>) {
  const path = shown?.screenPath ?? '';
  if (message.type === 'measure') void measured(message).catch(() => undefined);
  else if (message.type === 'see') void looking(message);
  else if (message.type === 'reveal') reveal(path, message.anchor);
  else if (message.type === 'rects')
    say({ bd: 1, type: 'rects', key: message.key, rects: rectsOf(path, message.anchors) });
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

/** Safari's pinch: not in the DOM typings. */
type GestureEvent = Event & { scale: number; clientX: number; clientY: number };

/** A pinch over the page must not zoom the browser: it is cancelled here and told to the viewer,
    which zooms the board. A plain two-finger scroll is left alone. */
function pinches() {
  // Not passive, or the event could not be cancelled.
  const options = { passive: false } as const;
  window.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const { deltaY: delta, deltaMode: mode, clientX: x, clientY: y } = event;
      say({ bd: 1, type: 'wheel', delta, mode, x, y });
    },
    options,
  );
  const gesture = (event: Event) => {
    event.preventDefault();
    const { scale, clientX: x, clientY: y } = event as GestureEvent;
    say({ bd: 1, type: 'gesture', start: event.type === 'gesturestart', scale, x, y });
  };
  document.addEventListener('gesturestart', gesture, options);
  document.addEventListener('gesturechange', gesture, options);
  document.addEventListener('gestureend', (event) => event.preventDefault(), options);
}

/** A press, scroll or key here is not seen by the viewer, which holds its own drawing off while the
    reader is at work: it is told, a few times a second at most. */
function tellsActs() {
  let said = -Infinity;
  const tell = () => {
    if (performance.now() - said < 200) return;
    said = performance.now();
    say({ bd: 1, type: 'acted' });
  };
  for (const type of ['pointerdown', 'wheel', 'touchmove', 'keydown'])
    document.addEventListener(type, tell, { capture: true, passive: true });
}

/** A plain press of a shortcut's key, not one typed into the page. */
function forViewer(event: KeyboardEvent): boolean {
  const { repeat, isComposing, ctrlKey, metaKey, altKey, defaultPrevented, key } = event;
  if (repeat || isComposing || ctrlKey || metaKey || altKey || defaultPrevented) return false;
  const at = event.composedPath()[0];
  const typing = at instanceof HTMLElement && (at.isContentEditable || at.matches('input, textarea, select'));
  return !typing && VIEWER_KEYS.test(key);
}

/** While Play is on, the viewer's shortcuts work with the focus in the page too. */
function passesKeys() {
  document.addEventListener('keydown', (event) => {
    if (shown?.run && forViewer(event)) say({ bd: 1, type: 'pressed', key: shown.key, press: event.key });
  });
}

/** Starts the runtime; `page` is what the check page adds to it. */
export function listen(page?: CheckPage) {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    const message = parseToFrame(event.data);
    if (message) heard(message, page);
  });
  // The check page reads the speeds a design gives, so there nothing overrides them.
  if (!page) calm();
  pinches();
  tellsActs();
  watchHands();
  window.addEventListener('resize', moved);
  window.addEventListener('resize', () => checking ?? refreshConditions());
  document.addEventListener('scroll', moved, true);
  document.addEventListener('transitionend', moved);
  document.addEventListener('click', onClick);
  document.addEventListener('auxclick', (event) => event.preventDefault());
  document.addEventListener('submit', (event) => event.preventDefault());
  points();
  passesKeys();
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (shown?.inspect) say({ bd: 1, type: 'escaped', key: shown.key });
    if (!shown?.run) return;
    // With nothing to close, Escape is the viewer's: it leaves full screen, then Play.
    if (closeAll()) told(null);
    else say({ bd: 1, type: 'escaped', key: shown.key });
  });
  say({ bd: 1, type: 'ready' });
}
