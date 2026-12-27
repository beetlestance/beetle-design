import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shortcutSettings, useShortcutSettings } from './settings.js';
import { ariaKey, keyCaps } from './shortcuts.js';

/** A control's hover label, written "Label (keys): hint", for example
    "Previous case (k or ←)" or "Approve (a)". */
export interface Tip {
  label: string;
  keys: string[];
  hint: string | undefined;
}

export function parseTip(text: string): Tip {
  const match = /^(.+?)(?: \(([^)]+)\))?(?:: ([^()]+))?$/.exec(text);
  const [, label = text, keys, hint] = match ?? [];
  return { label, keys: keys ? keys.split(' or ') : [], hint };
}

const SHORTCUT: Record<string, string> = { '←': 'ArrowLeft', '→': 'ArrowRight' };

/** Props for a control with a hover label. The keys are also given to assistive technology, as
    they are pressed now (the reviewer may have changed or turned off a shortcut). */
export function tip(text: string, opts: { focusOnly?: boolean } = {}): Record<string, string> {
  const settings = shortcutSettings();
  const keys = parseTip(text)
    .keys.map((k) => SHORTCUT[k] ?? ariaKey(k, settings))
    .filter((k): k is string => k !== undefined);
  const props: Record<string, string> = { 'data-tip': text };
  if (keys.length) props['aria-keyshortcuts'] = keys.join(' ');
  // Over the screenshot itself the label would hide what is under review: keyboard focus only.
  if (opts.focusOnly) props['data-tip-focus'] = '';
  return props;
}

/** A hover label that is a sentence: no keys or hint are read out of it. */
export const plainTip = (text: string) => ({ 'data-tip': text, 'data-tip-plain': '' });

/** The whole of a one-line name, told only while the element cuts it. */
export const cutTip = (text: string) => ({ ...plainTip(text), 'data-tip-cut': '' });

const CAP: Record<string, string> = { Escape: 'Esc' };
const LABEL_ID = 'hover-label';
const DELAY = 400;
/** How long the label waits for the pointer to cross from the control to it, or back. */
const GRACE = 300;

function tipOf(target: EventTarget | null): HTMLElement | null {
  const el = target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;
  return el?.hasAttribute('data-tip-cut') && el.scrollWidth <= el.clientWidth ? null : el;
}

function describe(el: HTMLElement, on: boolean) {
  if (on && !el.hasAttribute('aria-describedby')) el.setAttribute('aria-describedby', LABEL_ID);
  if (!on && el.getAttribute('aria-describedby') === LABEL_ID) el.removeAttribute('aria-describedby');
}

const inLabel = (node: EventTarget | null) =>
  node instanceof Node && Boolean(document.getElementById(LABEL_ID)?.contains(node));

/** The pointer is leaving `from` for `to`: away from both the control and its label. */
function leaves(shown: HTMLElement | undefined, to: EventTarget | null): boolean {
  return !(to instanceof Node && (shown?.contains(to) || inLabel(to)));
}

/** Which control's label shows: after a short rest under the pointer, or at once on keyboard
    focus. A click, Escape, or leaving the control hides it. The pointer may move from the control
    onto its label, which then stays (WCAG 1.4.13): leaving both hides it after a short grace. */
function useTarget(): HTMLElement | undefined {
  const [target, setTarget] = useState<HTMLElement>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let grace: ReturnType<typeof setTimeout> | undefined;
    let shown: HTMLElement | undefined;
    let pressedAt = 0;
    const show = (el: HTMLElement | undefined) => {
      clearTimeout(grace);
      shown = el;
      setTarget(el);
    };
    const hide = () => {
      clearTimeout(timer);
      show(undefined);
    };
    const over = (event: PointerEvent) => {
      const el = tipOf(event.target);
      if (inLabel(event.target) || (el && el === shown)) return clearTimeout(grace);
      if (!el || el.hasAttribute('data-tip-focus')) return;
      clearTimeout(timer);
      timer = setTimeout(() => show(el), DELAY);
    };
    const out = (event: PointerEvent) => {
      const from = tipOf(event.target);
      if (from && from !== shown && leaves(from, event.relatedTarget)) return clearTimeout(timer);
      if ((from === shown || inLabel(event.target)) && leaves(shown, event.relatedTarget)) {
        clearTimeout(grace);
        grace = setTimeout(hide, GRACE);
      }
    };
    const focus = (event: FocusEvent) => {
      const el = tipOf(event.target);
      if (el && Date.now() - pressedAt > 300) show(el);
    };
    const press = (event: PointerEvent) => {
      if (inLabel(event.target)) return;
      pressedAt = Date.now();
      hide();
    };
    const key = (event: KeyboardEvent) => event.key === 'Escape' && hide();
    const listeners: [string, EventListener][] = [
      ['pointerover', over as EventListener],
      ['pointerout', out as EventListener],
      ['focusin', focus as EventListener],
      ['focusout', hide],
      ['pointerdown', press as EventListener],
      ['keydown', key as EventListener],
    ];
    for (const [name, fn] of listeners) document.addEventListener(name, fn);
    return () => {
      clearTimeout(timer);
      clearTimeout(grace);
      for (const [name, fn] of listeners) document.removeEventListener(name, fn);
    };
  }, []);
  return target;
}

/** Where the label of a menu's row stands: beside the card, level with the row, so that it covers
    no other row. With no room there, a second card's label goes under or over it (its other side
    is the first card). */
function menuSpot(label: HTMLElement, el: HTMLElement, card: Element): [left: number, top: number] | undefined {
  const menu = card.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = label;
  const second = card.parentElement?.closest('.menu') != null;
  const level = Math.min(el.getBoundingClientRect().top, window.innerHeight - 8 - h);
  if (menu.right + 8 + w <= window.innerWidth - 8) return [menu.right + 8, level];
  if (!second) return menu.left - 8 - w >= 8 ? [menu.left - 8 - w, level] : undefined;
  const under = menu.bottom + 8 + h <= window.innerHeight - 8;
  return [Math.min(menu.left, window.innerWidth - 8 - w), under ? menu.bottom + 8 : menu.top - 8 - h];
}

function besideMenu(label: HTMLElement, el: HTMLElement): boolean {
  const card = el.closest('.menu');
  const spot = card ? menuSpot(label, el, card) : undefined;
  if (!spot) return false;
  label.style.left = `${Math.round(spot[0])}px`;
  label.style.top = `${Math.round(spot[1])}px`;
  return true;
}

/** Below the control, or above it near the bottom edge; never past the window's sides. Large
    controls (the screenshot) get it at their top left. */
function place(label: HTMLElement, el: HTMLElement) {
  if (besideMenu(label, el)) return;
  const box = el.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = label;
  const large = box.height > 120;
  const below = large ? box.top + 8 : box.bottom + 8;
  const top = below + h > window.innerHeight - 8 ? box.top - 8 - h : below;
  const centre = large ? box.left + 8 + w / 2 : box.left + box.width / 2;
  const left = Math.min(Math.max(8, centre - w / 2), window.innerWidth - 8 - w);
  label.style.top = `${Math.round(top)}px`;
  label.style.left = `${Math.round(left)}px`;
}

/** The hover labels of every control marked with `tip()`: the label, its shortcut keys as key
    caps, and a hint. One label for the page; the control it describes points to it. */
export function HoverLabel() {
  const target = useTarget();
  const settings = useShortcutSettings();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!target || !ref.current) return;
    // In the top layer, above an open menu.
    ref.current.hidePopover();
    ref.current.showPopover();
    place(ref.current, target);
    describe(target, true);
    return () => describe(target, false);
  }, [target]);
  // A menu button drops its label as it opens: there is then nothing to say.
  const text = target?.isConnected ? target.dataset.tip : undefined;
  if (!target || !text) return null;
  const { label, keys, hint } =
    target.dataset.tipPlain === undefined ? parseTip(text) : { label: text, keys: [], hint: undefined };
  return (
    <div ref={ref} id={LABEL_ID} role="tooltip" popover="manual" className="hover-label">
      <span>{label}</span>
      {keys.map((k) => keyCaps(k, settings)?.map((cap) => <kbd key={`${k}-${cap}`}>{CAP[cap] ?? cap}</kbd>))}
      {hint && <span className="hover-hint">{hint}</span>}
    </div>
  );
}
