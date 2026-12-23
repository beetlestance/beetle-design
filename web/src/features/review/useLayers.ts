import { useEffect, useRef, useState, type SetStateAction } from 'react';

const focused = () => (document.activeElement instanceof HTMLElement ? document.activeElement : null);

/** When a layer closes and the focus was inside it (now on nothing), focus goes back to the
    control that opened the layer, while that control is still on the page. */
function useFocusBack(layer: string | undefined, back: { current: HTMLElement | null }) {
  const shown = useRef(layer);
  useEffect(() => {
    const closed = shown.current !== undefined && layer !== shown.current;
    shown.current = layer;
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (closed && lost && back.current?.isConnected) back.current.focus();
  }, [layer, back]);
}

/** Floating layers. The queue, the comments and the findings drop below the loop one at a time; the case
    details open from the path. Closing one gives focus back to what opened it; Export comments is
    a dialog over them, which does the same. */
export function useLayers() {
  const [drop, setDrop] = useState<'list' | 'comments' | 'findings'>();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const [exportOpen, setExport] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const back = useRef<HTMLElement | null>(null);
  useFocusBack(drop ?? (detailsOpen ? 'details' : undefined), back);
  const toggle = (which: 'list' | 'comments' | 'findings') => (open?: boolean) => {
    if (open ?? drop !== which) back.current = focused();
    setDrop((now) => ((open ?? now !== which) ? which : now === which ? undefined : now));
  };
  const setDetails = (value: SetStateAction<boolean>) => {
    const next = typeof value === 'function' ? value(detailsOpen) : value;
    if (next && !detailsOpen) back.current = focused();
    setDetailsOpen(next);
  };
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
    findingsOpen: drop === 'findings',
    setFindings: toggle('findings'),
    detailsOpen,
    setDetails,
    focus,
    setFocus,
    closeAll,
    exportOpen,
    openExport: () => {
      opener.current = focused();
      setExport(true);
    },
    /** Closing gives focus back to the element that opened Export comments, while it is still on the page. */
    exportDialog: {
      onClose: () => setExport(false),
      returnFocus: () => (opener.current?.isConnected ? opener.current : null),
    },
  };
}
