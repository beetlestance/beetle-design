/* The Directions screen's bar: the side panel, the size every design is drawn in, and zoom. */
import { PanelButton } from '../../components/DockParts.js';
import { useEffect, useState } from 'react';
import { DesignDock } from '../design/DesignDock.js';
import { SizeChoices } from '../design/DesignControls.js';
import { SizeGroup } from '../design/SizeGroup.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import type { StageChrome } from '../design/useStageChrome.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { DirectionsView } from './useDirectionsView.js';

/** The share of its page's width a column is drawn at, followed as the columns change. */
function useColumnScale(width: number) {
  const [scale, setScale] = useState<number>();
  useEffect(() => {
    const board = document.querySelector('.dr-page');
    if (!board) return undefined;
    const watch = new ResizeObserver(() => setScale(board.clientWidth / width));
    watch.observe(board);
    return () => watch.disconnect();
  });
  return scale;
}

export function DirectionsDock(props: {
  workspace: ReadyWorkspace;
  view: DirectionsView;
  zoom: BoardZoom;
  chrome: StageChrome;
}) {
  const { workspace, view, zoom, chrome } = props;
  const { viewport } = view.look;
  const scale = useColumnScale(viewport.width);
  useReviewKeys(zoom.keys);
  return (
    <DesignDock
      groups={{
        panel: <PanelButton shown={chrome.shown} onToggle={chrome.togglePanel} />,
        size: <SizeChoices workspace={workspace} current={viewport.id} />,
        zoom: <SizeGroup zoom={zoom} scale={scale} />,
      }}
    />
  );
}
