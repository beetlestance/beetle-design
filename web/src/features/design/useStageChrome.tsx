/* What surrounds a design's stage and the reader may change: the side panel shown or hidden, focus
   mode, the surround and the pinned or hiding bottom bar. The surround and the pin are the ones
   screenshot Review keeps. */
import { useState } from 'react';
import { useDockWake } from '../review/useDockWake.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { nextOf, SURROUNDS, useViewPrefs } from '../review/useViewPrefs.js';
import { moving } from '../../components/boardMoves.js';

export function useStageChrome() {
  const [prefs, setPrefs] = useViewPrefs();
  const [hidden, setHidden] = useState(false);
  const [focus, setFocus] = useState(false);
  const [awake, wake] = useDockWake();
  const pinned = prefs.dock === 'pinned';
  useReviewKeys({
    f: moving(() => setFocus((on) => !on)),
    g: () => {
      setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) });
      wake();
    },
    p: () => {
      setPrefs({ dock: pinned ? 'auto' : 'pinned' });
      wake();
    },
    Escape: focus ? () => setFocus(false) : undefined,
  });
  return {
    prefs,
    setPrefs,
    wake,
    away: !pinned && !awake,
    /** The side panel is on the page. */
    shown: !hidden,
    togglePanel: () => setHidden((on) => !on),
    focus,
    setFocus,
    /** The stage's classes. */
    classOf: (talk: boolean, panned: boolean) =>
      [
        `surround-${prefs.surround}`,
        talk && 'is-talk',
        panned && 'is-panned',
        hidden && 'is-norail',
        focus && 'is-focus',
      ]
        .filter(Boolean)
        .join(' '),
  };
}

export type StageChrome = ReturnType<typeof useStageChrome>;
