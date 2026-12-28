/* What the chosen tool adds (Play's controls, the slider of Opacity): its own rounded bar
   above the bottom bar, centred on the button it belongs to. It stands after the bar in the zone,
   so Tab reaches it next. It slides out from behind the bar and back (motion.tsx). Styles:
   styles/guide.css. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useComeAndGo } from './motion.js';

const GAP = 8;

/** Where the right panel starts, or the window's end. Under the picture the panel spans the window
    and is no bound. */
function rightEdge(): number {
  const panel = document.querySelector('.rv-comments')?.getBoundingClientRect();
  const beside = panel && panel.width > 0 && panel.left > window.innerWidth / 2;
  return Math.min(window.innerWidth, beside ? panel.left : window.innerWidth) - GAP;
}

/** Where the button stands once the bar's own move is over (barMove.ts). */
function restingLeft(button: Element, dock: Element): number {
  let left = button.getBoundingClientRect().left;
  for (let up: Element | null = button; up && up !== dock; up = up.parentElement)
    left -= parseFloat(getComputedStyle(up).translate) || 0;
  return left;
}

/** Centred on the button and kept within the bar's own width; a bar too narrow for it gives it the
    window. */
function place(float: HTMLElement, anchor: string) {
  const zone = float.parentElement;
  const dock = zone?.querySelector<HTMLElement>(':scope > .rv-dock');
  // On its way from another's place it has that one's size.
  if (!zone || !dock || float.matches('.is-gliding')) return;
  const end = rightEdge();
  float.style.maxWidth = `${end - GAP}px`;
  const bar = dock.getBoundingClientRect();
  const button = dock.querySelector<HTMLElement>(anchor) ?? dock;
  const width = float.offsetWidth;
  const fits = width <= Math.min(bar.right, end) - bar.left;
  const [low, high] = fits ? [bar.left, Math.min(bar.right, end)] : [GAP, end];
  const left = Math.max(low, Math.min(restingLeft(button, dock) + button.offsetWidth / 2 - width / 2, high - width));
  const from = zone.getBoundingClientRect();
  float.style.left = `${left - from.left}px`;
  float.style.bottom = `${from.bottom - bar.top + GAP}px`;
}

/** Places it again whenever the bar, the panel or the window may have changed. */
function follow(float: HTMLElement, anchor: string): () => void {
  let frame = 0;
  const again = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => place(float, anchor));
  };
  const sized = new ResizeObserver(again);
  const zone = float.parentElement;
  for (const el of [float, zone, zone?.querySelector(':scope > .rv-dock'), document.documentElement])
    if (el) sized.observe(el);
  // The panel comes and goes with elements, and resizes nothing observed here.
  const changed = new MutationObserver(again);
  changed.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', again);
  zone?.addEventListener('scroll', again, true);
  return () => {
    cancelAnimationFrame(frame);
    sized.disconnect();
    changed.disconnect();
    window.removeEventListener('resize', again);
    zone?.removeEventListener('scroll', again, true);
  };
}

export function FloatingBar(props: {
  /** The bar's button it belongs to, as a selector inside the bar. */
  anchor: string;
  label: string;
  /** Holds buttons, which need less room at its ends than a slider does. */
  buttons?: boolean;
  children: ReactNode;
}) {
  const { anchor, label, buttons, children } = props;
  const float = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (float.current) place(float.current, anchor);
  });
  useComeAndGo(float, 'float');
  useLayoutEffect(() => (float.current ? follow(float.current, anchor) : undefined), [anchor]);
  return (
    <div ref={float} className="bar-float" role="group" aria-label={label}>
      <div className={buttons ? 'bar-float-in is-buttons' : 'bar-float-in'}>{children}</div>
    </div>
  );
}
