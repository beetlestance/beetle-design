/* Review's keys on the screenshot stage, and opening the guide, which changes what they do. */
import { guideKeys } from './Guide.js';
import { nextMode } from './compare/modes.js';
import { commentKeys } from './against/commentKeys.js';
import { nextCompare } from './Dock.js';
import type { ScreenState } from './ReviewBody.js';
import { screenKeys, useScreen } from './ScreenTabs.js';
import { cycleShot } from './selection.js';
import { useReviewKeys, type KeyMap } from './useReviewKeys.js';
import { nextOf, SURROUNDS, type ViewPrefs } from './useViewPrefs.js';
import { zoomKeys } from './useStageZoom.js';
import { moving } from '../../components/boardMoves.js';

/** The keys of the viewer plan. While the guide is open only its own keys work: next and back,
    `?` and Escape to close. */
export function useScreenKeys(state: ScreenState, go: (delta: number) => void, toggleList: () => void) {
  const { model, sel, work, links, layers, prefs, setPrefs, guide, wake, compare, zoom, against } = state;
  const [, goScreen] = useScreen();
  const cycle = (axis: 'skin' | 'viewport') => () => {
    const next = sel.shot && cycleShot(model, sel.shot, axis);
    if (next) sel.pickShot(next);
    wake();
  };
  const view = (change: Partial<ViewPrefs>) => () => {
    setPrefs(change);
    wake();
  };
  const closeAll = () => {
    layers.closeAll();
    work.closeComposer();
    work.cancelApprove();
    links.clearField();
  };
  const { comment, escape } = commentKeys(state, closeAll);
  // The guide leaves what is open where it is, so the picture keeps its size. It closes what
  // would be in its way: focus mode.
  const openGuide = () => {
    layers.clearForGuide();
    work.closeComposer();
    work.cancelApprove();
    links.clearField();
    guide.open();
  };
  const keys: KeyMap = {
    j: () => go(1),
    k: () => go(-1),
    l: toggleList,
    f: moving(() => layers.setFocus((on) => !on)),
    t: () => layers.togglePanel('comments'),
    h: () => layers.togglePanel('findings'),
    c: comment,
    a: () => work.approve(),
    s: cycle('skin'),
    v: moving(cycle('viewport')),
    b: moving(() => {
      const cmp = compare.active;
      if (against.on) against.pick(against.next);
      else if (cmp?.state === 'ready') compare.link.setMode(nextMode(cmp.options, cmp.mode));
      else if (sel.shot) setPrefs({ compare: nextCompare(model, sel.shot, prefs.compare) });
      wake();
    }),
    g: view({ surround: nextOf(SURROUNDS, prefs.surround) }),
    p: view({ dock: prefs.dock === 'pinned' ? 'auto' : 'pinned' }),
    '?': openGuide,
    e: layers.openExport,
    Escape: escape,
    ...screenKeys('review', goScreen),
    ...zoomKeys(zoom, (size) => view({ size })()),
  };
  // While Export comments is open, its dialog owns the keyboard (Escape closes it).
  useReviewKeys(layers.exportOpen ? {} : guide.step === undefined ? keys : guideKeys(guide));
  return openGuide;
}
