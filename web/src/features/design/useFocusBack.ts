import { useEffect, type RefObject } from 'react';

/** Play passed the keys on; with it over, the page would keep them, so the focus comes back. */
export function useFocusBack(frame: RefObject<HTMLIFrameElement | null>, running: boolean) {
  useEffect(() => {
    if (!running && document.activeElement === frame.current) frame.current?.blur();
  }, [frame, running]);
}
