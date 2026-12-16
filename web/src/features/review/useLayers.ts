import { useRef, useState } from 'react';

/** Floating layers. The queue and the comments panel drop below the loop one at a time; Export
    comments is a dialog over them, which gives focus back to what opened it. */
export function useLayers() {
  const [drop, setDrop] = useState<'list' | 'comments'>();
  const [detailsOpen, setDetails] = useState(false);
  const [focus, setFocus] = useState(false);
  const [exportOpen, setExport] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const toggle = (which: 'list' | 'comments') => (open?: boolean) =>
    setDrop((now) => ((open ?? now !== which) ? which : now === which ? undefined : now));
  const closeAll = () => {
    setFocus(false);
    setDrop(undefined);
    setDetails(false);
  };
  return {
    listOpen: drop === 'list',
    setList: toggle('list'),
    commentsOpen: drop === 'comments',
    setComments: toggle('comments'),
    detailsOpen,
    setDetails,
    focus,
    setFocus,
    closeAll,
    exportOpen,
    openExport: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setExport(true);
    },
    /** Closing gives focus back to the element that opened Export comments, while it is still on the page. */
    exportDialog: {
      onClose: () => setExport(false),
      returnFocus: () => (opener.current?.isConnected ? opener.current : null),
    },
  };
}
