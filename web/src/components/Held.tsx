/* What is on screen stays, whole, until what replaces it has drawn. A change of `id` mounts the new
   view under the old one, which keeps the address it was drawn at, and takes the old one off once
   the new says nothing is on its way (`drawn`), or after CAP. Nothing dims and nothing is empty. */
import {
  createContext,
  Suspense,
  useContext,
  useDeferredValue,
  useLayoutEffect,
  useRef,
  useState,
  type Context,
  type ReactNode,
} from 'react';
import { useLocation, type Location } from 'react-router-dom';
import { drawn } from './drawn.js';
import { glide } from './glide.js';

/** The longest the old view stays. */
const CAP = 1200;

/** True in a view that is on its way out: it takes no shortcut. */
export const Leaving = createContext(false);

interface Layer {
  id: string;
  location: Location;
}

/** Watches the new view until it has drawn. */
function useArrival(element: HTMLElement | null, arrived: () => void) {
  const done = useRef(arrived);
  useLayoutEffect(() => {
    done.current = arrived;
  });
  useLayoutEffect(() => {
    if (!element) return undefined;
    const asked = performance.now();
    let frame = 0;
    // Two frames first: effects, and what measures itself, draw after the view does.
    let wait = 2;
    const look = () => {
      if (wait-- <= 0 && (drawn(element) || performance.now() - asked > CAP)) return done.current();
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [element]);
}

/** Focus on a control of the old view goes to the same control of the new one; a tab's, to the
    chosen tab. */
function keepFocus(to: HTMLElement) {
  const from = document.activeElement;
  if (!(from instanceof HTMLElement) || !from.closest('.held.is-over')) return;
  const label = from.getAttribute('aria-label');
  const same =
    from.getAttribute('role') === 'tab'
      ? '[role="tab"][aria-selected="true"]'
      : label && `${from.tagName}[aria-label="${CSS.escape(label)}"]`;
  if (!same) return;
  // Nothing takes focus while it is inert, which the new view is until this draw.
  to.inert = false;
  to.querySelector<HTMLElement>(same)?.focus({ preventScroll: true });
}

/** `id` says which view an address has; `holds`, whether one waits for the next. `chosen` tells the
    old view what was pressed, so that its tabs answer at once. */
export function Held(props: {
  id: (location: Location) => string;
  holds?: (from: string, to: string) => boolean;
  chosen: Context<string | undefined>;
  /** What stands while code of the view is still being fetched, with nothing to keep. */
  fallback?: ReactNode;
  children: (location: Location) => ReactNode;
}) {
  const { id, holds, chosen: Chosen, fallback, children } = props;
  const leaving = useContext(Leaving);
  const location = useLocation();
  const key = id(location);
  const [shown, setShown] = useState<Layer>({ id: key, location });
  const same = key === shown.id || holds?.(shown.id, key) === false;
  // The address of the view on screen is kept while it is the one asked for.
  if (same && shown.location !== location) setShown({ id: key, location });
  // The new view is drawn without holding back the answer to the press.
  const next = useDeferredValue(key);
  const coming = !same && next === key ? { id: key, location } : undefined;
  const [under, setUnder] = useState<HTMLElement | null>(null);
  const above = useRef<HTMLDivElement>(null);
  // What the bars and panels do once the old view is off (glide.ts).
  const move = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    move.current?.();
    move.current = undefined;
  }, [shown.id]);
  useArrival(coming ? under : null, () => {
    if (under) keepFocus(under);
    if (under && above.current) move.current = glide(above.current, under);
    setShown({ id: key, location });
  });
  const layers = same ? [{ id: key, location }] : [shown, ...(coming ? [coming] : [])];
  return layers.map((layer) => {
    const over = !same && layer.id === shown.id;
    const arriving = !same && !over;
    return (
      <div key={layer.id} ref={arriving ? setUnder : above} className={over ? 'held is-over' : 'held'} inert={arriving}>
        <Leaving value={leaving || over}>
          <Chosen value={over ? key : undefined}>
            <Suspense fallback={fallback}>{children(layer.location)}</Suspense>
          </Chosen>
        </Leaving>
      </div>
    );
  });
}
