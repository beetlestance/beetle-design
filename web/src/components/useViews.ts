/* Which views are on the page (Held.tsx): the one shown, the one on its way in or out, and those
   kept, and the change from one to the next. */
import {
  createContext,
  useContext,
  useDeferredValue,
  useLayoutEffect,
  useRef,
  useState,
  type Context,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { useLocation, type Location } from 'react-router-dom';
import { CAP, CAP_IN_PLACE, drawn } from './drawn.js';
import { glide, pageColour, type Swap } from './glide.js';

interface Layer {
  id: string;
  location: Location;
}

/** True in a view that is not on screen yet, or no more: views inside it change at once, since
    nobody saw the one they would move from. */
export const Offstage = createContext(false);

/** In the order they were first drawn, which never changes: a live page that is moved loads again. */
interface Views {
  layers: readonly Layer[];
  shown: string;
  /** On its way off, beside or over the one shown. */
  out?: string | undefined;
}

const put = (layers: readonly Layer[], layer: Layer): readonly Layer[] => {
  const at = layers.findIndex((one) => one.id === layer.id);
  if (at < 0) return [...layers, layer];
  return layers[at]?.location === layer.location ? layers : layers.with(at, layer);
};

const capOf = (way: number) => (way === 0 ? CAP_IN_PLACE : CAP);

/** Watches the new view until it has drawn. */
function useArrival(element: HTMLElement | null, cap: number, arrived: () => void) {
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
      if (wait-- <= 0 && (drawn(element) || performance.now() - asked > cap)) return done.current();
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [element, cap]);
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

export interface HeldProps {
  /** Which view an address has. */
  id: (location: Location) => string;
  /** Whether one waits for the next. */
  holds?: (from: string, to: string) => boolean;
  /** Where a view stands among those of its row, from the left; without a place it is in none. */
  order?: (id: string) => number | undefined;
  /** Whether a view stays while `shown` is on screen. */
  keeps?: (id: string, shown: string) => boolean;
  /** Tells the old view what was pressed, so that its tabs answer at once. */
  chosen: Context<string | undefined>;
  /** What stands while code of the view is still being fetched, with nothing to keep. */
  fallback?: ReactNode;
  children: (location: Location) => ReactNode;
}

const never = () => undefined;
const none = () => false;
const always = () => true;

type Order = NonNullable<HeldProps['order']>;
type Holds = (a: string, b: string) => boolean;

/** 1 to a view at the right, -1 to one at the left, 0 where they are not in one row. */
function wayOf(order: Order, from: string, to: string): number {
  const [a, b] = [order(from), order(to)];
  return a === undefined || b === undefined ? 0 : Math.sign(b - a);
}

/** The colour a view stands on stays behind it while the next is drawn. */
function useGround(elements: Map<string, HTMLElement>, shown: string, rests: boolean) {
  useLayoutEffect(() => {
    const view = rests ? undefined : elements.get(shown);
    if (!view) return undefined;
    view.style.background = pageColour(view);
    return () => void view.style.removeProperty('background');
  }, [elements, shown, rests]);
}

/** Once the new view has drawn: it is the one shown, and the old one on its way out. */
function arrive(views: Views, to: Layer, kept: (id: string) => boolean, out: string | undefined): Views {
  const layers = put(views.layers, to).filter((one) => one.id === to.id || one.id === out || kept(one.id));
  return { layers, shown: to.id, out };
}

function leave(views: Views, from: string, stays: boolean): Views {
  if (views.out !== from) return views;
  return { shown: views.shown, layers: views.layers.filter((one) => one.id !== from || stays) };
}

/** The address of the view on screen is kept while it is the one asked for. Another one takes its
    place at once, with only the views `kept` beside it. */
function stay(views: Views, to: Layer, set: (views: Views) => void, kept: (id: string) => boolean) {
  const same = to.id === views.shown;
  const layers = put(same ? views.layers : views.layers.filter((one) => kept(one.id)), to);
  if (!same) set({ layers, shown: to.id });
  else if (layers !== views.layers) set({ ...views, layers });
}

/** Whether the address asked for is drawn at once, and which of the other views then stay. */
function useAtOnce(from: string, key: string, holds: Holds, keeps: Holds) {
  const offstage = useContext(Offstage);
  return {
    same: offstage || key === from || !holds(from, key),
    kept: (one: string) => offstage && keeps(one, key),
  };
}

/** What is on the page: the view shown, the one on its way in and those kept, and the change from
    one to the next. */
export function useViews({ id, holds = always, order = never, keeps = none }: HeldProps) {
  const location = useLocation();
  const key = id(location);
  const [views, setViews] = useState<Views>({ layers: [{ id: key, location }], shown: key });
  const [elements] = useState(() => new Map<string, HTMLElement>());
  const from = views.shown;
  const { same, kept } = useAtOnce(from, key, holds, keeps);
  if (same) stay(views, { id: key, location }, setViews, kept);
  // The new view is drawn without holding back the answer to the press.
  const next = useDeferredValue(key);
  const coming = !same && next === key ? key : undefined;
  const [under, setUnder] = useState<HTMLElement | null>(null);
  const swap = useRef<Swap>(undefined);
  useGround(elements, from, same);

  const way = wayOf(order, from, key);
  useArrival(coming ? under : null, capOf(way), () => {
    const old = elements.get(from);
    if (!old || !under) return;
    // One that has not drawn by now is not kept: what it waits for would not be heard.
    const stays = drawn(old) && keeps(from, key);
    swap.current?.stop();
    keepFocus(under);
    const move = glide(old, under, way);
    swap.current = move;
    setViews((now) =>
      arrive(now, { id: key, location }, (one) => (one === from ? stays : keeps(one, key)), move && from),
    );
    // Off the page in the same frame as its move ends.
    move?.whenOver(() => flushSync(() => setViews((now) => leave(now, from, stays))));
  });
  // With the old view beside the new, before the page is painted.
  useLayoutEffect(() => swap.current?.start(), [from]);

  const layers = coming ? put(views.layers, { id: key, location }) : views.layers;
  return { layers, elements, setUnder, at: { key, same, coming, shown: from, out: views.out } };
}
