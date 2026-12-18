import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shortcutSettings, useShortcutSettings } from './settings.js';
import { ariaKey, keyCaps } from './shortcuts.js';

/** A control's hover label, written "Label (keys): hint", for example
    "Previous case (k or ←)" or "Request changes (r): needs a comment". */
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

const CAP: Record<string, string> = { Escape: 'Esc' };
const LABEL_ID = 'hover-label';
const DELAY = 400;

function tipOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;
}

function describe(el: HTMLElement, on: boolean) {
  if (on && !el.hasAttribute('aria-describedby')) el.setAttribute('aria-describedby', LABEL_ID);
  if (!on && el.getAttribute('aria-describedby') === LABEL_ID) el.removeAttribute('aria-describedby');
}

/** Which control's label shows: after a short rest under the pointer, or at once on keyboard
    focus. A click, Escape, or leaving the control hides it. */
function useTarget(): HTMLElement | undefined {
  const [target, setTarget] = useState<HTMLElement>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pressedAt = 0;
    const hide = () => {
      clearTimeout(timer);
      setTarget(undefined);
    };
    const over = (event: PointerEvent) => {
      const el = tipOf(event.target);
      if (!el || el.hasAttribute('data-tip-focus')) return;
      clearTimeout(timer);
      timer = setTimeout(() => setTarget(el), DELAY);
    };
    const out = (event: PointerEvent) => {
      const el = tipOf(event.target);
      if (el && !el.contains(event.relatedTarget as Node | null)) hide();
    };
    const focus = (event: FocusEvent) => {
      const el = tipOf(event.target);
      if (el && Date.now() - pressedAt > 300) setTarget(el);
    };
    const press = () => {
      pressedAt = Date.now();
      hide();
    };
    const key = (event: KeyboardEvent) => event.key === 'Escape' && hide();
    const listeners: [string, EventListener][] = [
      ['pointerover', over as EventListener],
      ['pointerout', out as EventListener],
      ['focusin', focus as EventListener],
      ['focusout', hide],
      ['pointerdown', press],
      ['keydown', key as EventListener],
    ];
    for (const [name, fn] of listeners) document.addEventListener(name, fn);
    return () => {
      clearTimeout(timer);
      for (const [name, fn] of listeners) document.removeEventListener(name, fn);
    };
  }, []);
  return target;
}

/** Below the control, or above it near the bottom edge; never past the window's sides. Large
    controls (the screenshot) get it at their top left. */
function place(label: HTMLElement, el: HTMLElement) {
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
    place(ref.current, target);
    describe(target, true);
    return () => describe(target, false);
  }, [target]);
  if (!target?.isConnected) return null;
  const { label, keys, hint } = parseTip(target.dataset.tip ?? '');
  return (
    <div ref={ref} id={LABEL_ID} role="tooltip" className="hover-label">
      <span>{label}</span>
      {keys.map((k) => keyCaps(k, settings)?.map((cap) => <kbd key={`${k}-${cap}`}>{CAP[cap] ?? cap}</kbd>))}
      {hint && <span className="hover-hint">{hint}</span>}
    </div>
  );
}
