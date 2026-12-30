/* What the link says about the view: version, profile, skin, viewport, state, the mode and the Matrix
   filters. Every view is a stable link; an unknown value falls back to the design's first. */
import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Design } from './model.js';
import { DRAFT } from './versions.js';

export type Change = Record<string, string | undefined>;

export function withQuery(params: URLSearchParams, change: Change): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) next.delete(k);
    else next.set(k, v);
  }
  return next;
}

const KEPT = ['version', 'revision', 'profile', 'content', 'skin', 'vp', 'at', 'scope'];

/** The query another view of the design opens with: what holds across views, then `change`. */
export function carried(params: URLSearchParams, change: Change = {}): string {
  const kept = new URLSearchParams([...params].filter(([k]) => KEPT.includes(k)));
  const query = withQuery(kept, change).toString();
  return query ? `?${query}` : '';
}

export const designPath = (project: string) => `/projects/${encodeURIComponent(project)}/design`;
export const checksPath = (project: string) => `${designPath(project)}/checks`;
/** Review on a screen; without one, as in a design that has no screen, on its components. */
export const screenPath = (project: string, screen: string | undefined) =>
  `${designPath(project)}/screens${screen ? `/${encodeURIComponent(screen)}` : ''}`;

const pick = <T extends { id: string }>(list: readonly T[], id: string | null, fallback?: string): T =>
  list.find((x) => x.id === id) ?? list.find((x) => x.id === fallback) ?? (list[0] as T);

/** Review with Compare on variants. A link that names a direction, the API's word for a variant, is
    one too. */
export const showsVariants = (params: URLSearchParams) =>
  params.get('compare') === 'variants' || params.has('direction');

/** The version a design's views are asked for. Variants are held against the head, whatever the link
    names. */
export const askedVersion = (params: URLSearchParams) => (showsVariants(params) ? DRAFT : params.get('version'));

/** What leaving any Compare takes out of the link. */
export const NO_COMPARE: Change = {
  against: undefined,
  sel: undefined,
  compare: undefined,
  direction: undefined,
  one: undefined,
  way: undefined,
  run: undefined,
  as: undefined,
  back: undefined,
  inspect: undefined,
  comment: undefined,
  finding: undefined,
};

/** The two ways that lay one live page over another, as the link's `way` says them. */
export const overlayOf = (params: URLSearchParams): 'swipe' | 'diff' | undefined => {
  const way = params.get('way');
  return way === 'swipe' || way === 'diff' ? way : undefined;
};

/** The way the link asks to compare an earlier version by; side by side without one. */
export const wayOf = (params: URLSearchParams) =>
  overlayOf(params) ?? (params.get('way') === 'alone' ? 'alone' : 'beside');

/** What a change of mode takes into the link; the panel opens on what the mode shows. */
export const toMode = (mode: 'comment' | 'inspect' | 'play') => ({
  run: mode === 'play' ? '1' : undefined,
  // Play starts with no flow, and who it was viewed as goes with it.
  flow: undefined,
  ...(mode === 'play' ? {} : { as: undefined }),
  inspect: mode === 'inspect' ? '1' : undefined,
  ...(mode === 'inspect' ? { panel: undefined, finding: undefined, break: undefined } : {}),
});

/** The design's skin, viewport and profile as the link chooses them. */
export function lookOf(design: Design, params: URLSearchParams, theme: string) {
  const { skins, viewports, profiles } = design.file;
  const widest = [...viewports].sort((a, b) => a.width - b.width);
  const fallback = viewports.find((v) => v.id === 'desktop')?.id ?? widest.at(-1)?.id;
  return {
    // Without a choice, the design's skin of the viewer's own theme.
    skin: pick(skins, params.get('skin'), theme),
    viewport: pick(viewports, params.get('vp'), fallback),
    profile: pick(profiles, params.get('profile')),
  };
}

/** The link and a setter that keeps the rest of it. `replace` leaves no history entry. */
export function useQueryChange() {
  const [params, setParams] = useSearchParams();
  const change = useCallback(
    // From the address itself: the router's own copy is a render behind during quick presses.
    (next: Change, replace = true) =>
      // The entry's own state stays, such as how far Play has come (usePlay.ts), unless the mode
      // changes: that ends the play.
      setParams(withQuery(new URLSearchParams(window.location.search), next), {
        replace,
        state: 'run' in next ? null : (window.history.state as { usr?: unknown } | null)?.usr,
      }),
    [setParams],
  );
  return [params, change] as const;
}
