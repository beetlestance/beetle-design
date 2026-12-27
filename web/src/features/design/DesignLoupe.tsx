/* The Matrix's magnifier over thumbnail cells: the page of one cell at its own size, beside it. The same
   keys and arithmetic as over screenshots; it takes no pointer events. */
import { useEffect, useState } from 'react';
import { useCellRect } from '../review/matrix/Magnifier.js';
import { imagePoint, loupeOffset, loupeRoom, loupeSize, placeLoupe, type Rect } from '../review/matrix/magnify.js';
import type { LoupeState, PointerAt } from '../review/matrix/useLoupe.js';
import type { Frame } from '../review/useViewPrefs.js';
import { screenPreview, sized } from './preview.js';
import { stateName, type Design } from './model.js';

interface Loupe {
  open: LoupeState | null;
  pointer: PointerAt | null;
}

/** The cell that has the focus, for the keyboard. */
function useFocusedCell(root: HTMLElement | null) {
  const [id, setId] = useState<string>();
  useEffect(() => {
    if (!root) return undefined;
    const on = (event: FocusEvent) =>
      setId((event.target as Element).closest<HTMLElement>('[data-cell]')?.dataset.cell);
    root.addEventListener('focusin', on);
    return () => root.removeEventListener('focusin', on);
  }, [root]);
  return id;
}

/** The cell shown: under the pointer, or the focused one. */
function shownCell({ open, pointer }: Loupe, focused: string | undefined) {
  if (!open) return { id: undefined, pointer: null };
  if (open.source === 'focus' || (!pointer && open.hold === 'button')) return { id: focused, pointer: null };
  return { id: pointer?.id, pointer };
}

/** A cell's id is `screen/state/skin/viewport`. */
function cellOf(design: Design, id: string | undefined) {
  const [screenId, stateId, skinId, viewportId] = id?.split('/') ?? [];
  const screen = design.screens.find((s) => s.id === screenId);
  const state = screen?.states.find((s) => s.id === stateId);
  const skin = design.file.skins.find((s) => s.id === skinId);
  const viewport = design.file.viewports.find((v) => v.id === viewportId);
  if (!screen || !state || !skin || !viewport) return undefined;
  const label = [screen.title, stateName(state.id), skin.label, viewport.label].join(', ');
  return { screen, state, skin: skin.id, viewport, label };
}

type Target = NonNullable<ReturnType<typeof cellOf>>;

function Glass(props: {
  design: Design;
  profile: string;
  target: Target;
  frame: Frame;
  rect: Rect;
  pointer: PointerAt | null;
}) {
  const { design, profile, target, frame, rect, pointer } = props;
  const { screen, state, skin, viewport, label } = target;
  const win = { width: window.innerWidth, height: window.innerHeight };
  const box = loupeSize(win);
  const at = pointer ? { x: pointer.x - rect.x, y: pointer.y - rect.y } : { x: rect.width / 2, y: 0 };
  const offset = loupeOffset(imagePoint(frame, rect, viewport, at), viewport, loupeRoom(box));
  const place = placeLoupe(rect, box, win);
  const src = screenPreview(design, { screen, state, profile, skin, viewport });
  if (!src || !screen.profiles.includes(profile)) return null;
  return (
    <div className="mx-loupe" aria-hidden="true" style={{ left: place.x, top: place.y, ...box }}>
      <div className="dz-loupe-page" style={{ left: offset.x, top: offset.y }}>
        <img
          key={src}
          src={sized(src, viewport.width, viewport.width)}
          width={viewport.width}
          height={viewport.height}
          alt={label}
        />
      </div>
    </div>
  );
}

export function DesignLoupe(props: {
  design: Design;
  profile: string;
  frame: Frame;
  root: HTMLElement | null;
  loupe: Loupe;
}) {
  const { design, profile, frame, root, loupe } = props;
  const focused = useFocusedCell(root);
  const { id, pointer } = shownCell(loupe, focused);
  const target = cellOf(design, id);
  const rect = useCellRect({ current: root }, target ? id : undefined);
  return (
    <>
      <p className="sr-only" role="status">
        {target ? `Magnifier: ${target.label}` : ''}
      </p>
      {target && rect && <Glass {...{ design, profile, target, frame, rect, pointer }} />}
    </>
  );
}
