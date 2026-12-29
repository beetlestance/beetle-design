import { useLayoutEffect, useRef } from 'react';
import type { ToFrame } from '../../../frame/protocol.js';
import { magnified } from '../review/usePinch.js';

/** A frame cannot see that the browser has magnified the page, and has to leave a pinch out to it
    then. A thumbnail takes no pointer and is not told. */
export function useMagnified(
  latest: { readonly current: { inert?: boolean | undefined } },
  link: { readonly current: { ready: boolean; magnified: boolean } },
  post: { readonly current: (message: ToFrame) => void },
) {
  const tell = useRef(() => {
    const state = link.current;
    const on = magnified();
    if (!state.ready || latest.current.inert || on === state.magnified) return;
    state.magnified = on;
    post.current({ bd: 1, type: 'magnified', on });
  });
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const changed = tell.current;
    changed();
    viewport?.addEventListener('resize', changed);
    return () => viewport?.removeEventListener('resize', changed);
  }, []);
  return tell;
}
