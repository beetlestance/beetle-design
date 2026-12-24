/* What the Directions screen's link says, filled in from the design and the window: the screen,
   state, skin, size, which designs are shown, and whose comments are open. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { DesignResponse } from '@beetle-design/contracts';
import { useTheme } from '../../components/Theme.js';
import type { Design } from '../design/model.js';
import { lookOf, useQueryChange, type Change } from '../design/view.js';
import type { Direction } from './data.js';
import { defaultStateOf, firstScreen, screenList } from './model.js';

/** A desktop window shows every design, a tablet's two and a phone's one. */
export type Window = 'phone' | 'tablet' | 'desktop';

const PHONE = '(max-width: 560px)';
const TABLET = '(max-width: 1000px)';

const windowNow = (): Window =>
  window.matchMedia(PHONE).matches ? 'phone' : window.matchMedia(TABLET).matches ? 'tablet' : 'desktop';

function onResize(changed: () => void) {
  const queries = [window.matchMedia(PHONE), window.matchMedia(TABLET)];
  for (const query of queries) query.addEventListener('change', changed);
  return () => {
    for (const query of queries) query.removeEventListener('change', changed);
  };
}

export const useWindow = () => useSyncExternalStore(onResize, windowNow);

const SLOTS: Record<Window, number> = { phone: 1, tablet: 2, desktop: Infinity };

/** Which designs are on view: those the link names that there are, filled up to what the window
    holds; a phone starts on the first direction. In the order of `all`. */
function shownOf(all: string[], asked: string[], size: Window): string[] {
  const slots = SLOTS[size];
  const named = asked.filter((id) => all.includes(id)).slice(-slots);
  const usual = size === 'phone' ? [...all.slice(1), ...all.slice(0, 1)] : all;
  const filled = [...named, ...usual.filter((id) => !named.includes(id))].slice(0, slots);
  return all.filter((id) => filled.includes(id));
}

function lookFor(design: Design, params: URLSearchParams, theme: string, size: Window) {
  const narrowest = [...design.file.viewports].sort((a, b) => a.width - b.width)[0]?.id ?? '';
  const filled = new URLSearchParams(params);
  if (!filled.has('vp') && size !== 'desktop') filled.set('vp', narrowest);
  return lookOf(design, filled, theme);
}

interface Input {
  answer: DesignResponse;
  design: Design;
  /** The open directions. */
  open: Direction[];
  /** The directions have answered: only then is the first screen known. */
  known: boolean;
}

export function useDirectionsView({ design, open, known }: Input) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const size = useWindow();
  const look = lookFor(design, params, theme, size);
  const screens = useMemo(() => screenList(design, open), [design, open]);
  const asked = params.get('screen');
  const index = Math.max(
    0,
    screens.findIndex((s) => s.id === (asked ?? firstScreen(design, open))),
  );
  const screen = screens[index] as { id: string; title: string };
  // Kept in the link once chosen, so an edit elsewhere does not move the person to another screen.
  useEffect(() => {
    if (known && asked !== screen.id) change({ screen: screen.id });
  }, [known, asked, screen.id, change]);
  const own = design.screens.find((s) => s.id === screen.id);
  const state = params.get('state') ?? (own ? defaultStateOf(own).id : undefined);
  const all = ['today', ...open.map((d) => d.id)];
  const talk = params.get('talk');
  // The design whose comments the link opens is on view, whatever the window holds.
  const chosen = (params.get('show')?.split(',') ?? []).filter((id) => id !== talk);
  const shown = shownOf(all, talk === null ? chosen : [...chosen, talk], size);
  const go = (id: string, more: Change = {}) =>
    change({ screen: id, state: undefined, comment: undefined, ...more }, false);
  return {
    params,
    change,
    size,
    look,
    screens,
    screen,
    index,
    state,
    shown,
    /** Chooses a design for a tablet's two or a phone's one; the one chosen longest ago gives way. */
    show: (id: string) => {
      if (shown.includes(id)) return;
      const last = (params.get('show')?.split(',') ?? shown).filter((x) => shown.includes(x));
      const kept = [...last, ...shown.filter((x) => !last.includes(x))].slice(-(SLOTS[size] - 1));
      change({ show: [...(SLOTS[size] > 1 ? kept : []), id].join(','), talk: undefined, comment: undefined });
    },
    step: (by: number) => go((screens[(index + by + screens.length) % screens.length] as { id: string }).id),
    go,
    talk: talk !== null && shown.includes(talk) ? talk : undefined,
    setTalk: (id: string | undefined) => change({ talk: id, comment: undefined, panel: undefined }),
  };
}

export type DirectionsView = ReturnType<typeof useDirectionsView>;
