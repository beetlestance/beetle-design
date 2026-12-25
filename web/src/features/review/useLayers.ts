import { useEffect, useRef, useState } from 'react';

const focused = () => (document.activeElement instanceof HTMLElement ? document.activeElement : null);

/** When the right panel closes and the focus was inside it (now on nothing), focus goes back to the
    control that opened it, while that control is still on the page. */
function useFocusBack(layer: string | undefined, back: { current: HTMLElement | null }) {
  const shown = useRef(layer);
  useEffect(() => {
    const closed = shown.current !== undefined && layer !== shown.current;
    shown.current = layer;
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (closed && lost && back.current?.isConnected) back.current.focus();
  }, [layer, back]);
}

/** What the right panel shows: the case's comments or findings, or the comments on screens that
    are gone. */
export type Panel = 'comments' | 'findings' | 'gone';

export const narrow = () => window.matchMedia('(max-width: 760px)').matches;

const findingLinked = () => new URLSearchParams(window.location.search).has('finding');

/** A link to a finding opens its tab; else comments stand open, except where they would cover the
    screenshot. */
function firstPanel(): Panel | undefined {
  if (findingLinked()) return 'findings';
  return narrow() ? undefined : 'comments';
}

/** The right panel. While comparing it starts closed, so that both pictures are large; each way of
    looking keeps its own. Closing it gives focus back to what opened it. */
function useRightPanel(comparing: boolean) {
  const [alone, setAlone] = useState(firstPanel);
  const [beside, setBeside] = useState<Panel | undefined>(() => (findingLinked() ? 'findings' : undefined));
  const panel = comparing ? beside : alone;
  const back = useRef<HTMLElement | null>(null);
  useFocusBack(panel, back);
  const setPanel = (next: Panel | undefined) => {
    if (next !== undefined && panel === undefined) back.current = focused();
    (comparing ? setBeside : setAlone)(next);
  };
  const togglePanel = (which: Panel) => setPanel(panel === which ? undefined : which);
  return { panel, setPanel, togglePanel };
}

/** The side panel, the right panel and focus mode; Export comments is a dialog over them. */
export function useLayers(comparing: boolean) {
  const right = useRightPanel(comparing);
  const [side, setSide] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [needs, setNeeds] = useState(false);
  const [focus, setFocus] = useState(false);
  const [exportOpen, setExport] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  return {
    ...right,
    /** The side panel of a wide window; the sheet of a narrow one. */
    side,
    sheet,
    setSheet,
    toggleSide: () => (narrow() ? setSheet((on) => !on) : setSide((on) => !on)),
    needs,
    setNeeds,
    focus,
    setFocus,
    closeAll: () => {
      setFocus(false);
      setSheet(false);
      right.setPanel(undefined);
    },
    clearForGuide: () => {
      setFocus(false);
      setSheet(false);
      if (narrow()) right.setPanel(undefined);
    },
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
