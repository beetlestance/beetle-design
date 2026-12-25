/* What surrounds a design's stage and the reader may change: the side panel shown or hidden, focus
   mode, the surround and the pinned or hiding bottom bar. The surround and the pin are the ones
   screenshot Review keeps. */
import { useState } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { useDockWake } from '../review/Dock.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { nextOf, SURROUNDS, useViewPrefs } from '../review/useViewPrefs.js';

export const isNarrow = () => window.matchMedia('(max-width: 760px)').matches;

export function useStageChrome() {
  const [prefs, setPrefs] = useViewPrefs();
  const [sheet, setSheet] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [focus, setFocus] = useState(false);
  const [awake, wake] = useDockWake();
  const pinned = prefs.dock === 'pinned';
  useReviewKeys({
    f: () => setFocus((on) => !on),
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
    /** The side panel is on the page; on a narrow window it is a sheet, `sheet` says whether open. */
    rail: !hidden || isNarrow(),
    shown: isNarrow() ? sheet : !hidden,
    sheet,
    closeSheet: () => setSheet(false),
    togglePanel: () => (isNarrow() ? setSheet((on) => !on) : setHidden((on) => !on)),
    setFocus,
    exit: focus && (
      <button type="button" className="btn dz-unfocus" {...tip('Leave focus mode (f)')} onClick={() => setFocus(false)}>
        Leave focus
      </button>
    ),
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
