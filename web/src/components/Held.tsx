/* The views of a page as a pager. What is on screen stays, whole, until what replaces it has drawn:
   a change of `id` mounts the new view under the old one, which keeps the address it was drawn at.
   Then the two change places: they slide when they stand in a row (`order`), else the new one fades
   in over the old (glide.ts). A view that `keeps` stays, unseen and with nothing of it running, so that
   coming back to it is at once. */
import { Activity, createContext, Suspense, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Offstage, useViews, type HeldProps } from './useViews.js';

/** True in a view that is on its way out: it takes no shortcut. */
export const Leaving = createContext(false);

type Stands = 'is-shown' | 'is-coming' | 'is-over' | 'is-out' | 'is-kept';

function standOf(id: string, { same, coming, shown, out }: ReturnType<typeof useViews>['at']): Stands {
  if (id === coming) return 'is-coming';
  if (id === shown) return same ? 'is-shown' : 'is-over';
  return id === out ? 'is-out' : 'is-kept';
}

export function Held(props: HeldProps) {
  const { chosen: Chosen, fallback, children } = props;
  const leaving = useContext(Leaving);
  const offstage = useContext(Offstage);
  const { layers, elements, setUnder, at } = useViews(props);
  return layers.map(({ id, location }) => {
    const stands = standOf(id, at);
    const goes = stands === 'is-over' || stands === 'is-out';
    return (
      <Activity key={id} mode={stands === 'is-kept' ? 'hidden' : 'visible'}>
        <Box {...{ id, elements, stands }} onUnder={stands === 'is-coming' ? setUnder : undefined}>
          <Offstage value={offstage || stands === 'is-coming' || stands === 'is-kept'}>
            <Leaving value={leaving || goes}>
              <Chosen value={stands === 'is-over' ? at.key : undefined}>
                <Suspense fallback={fallback}>{children(location)}</Suspense>
              </Chosen>
            </Leaving>
          </Offstage>
        </Box>
      </Activity>
    );
  });
}

/** The box of one view, which has none of its own at rest. */
function Box(props: {
  id: string;
  stands: Stands;
  elements: Map<string, HTMLElement>;
  onUnder: ((element: HTMLElement | null) => void) | undefined;
  children: ReactNode;
}) {
  const { id, stands, elements, onUnder, children } = props;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (element) elements.set(id, element);
    return () => void elements.delete(id);
  }, [elements, id]);
  useLayoutEffect(() => {
    onUnder?.(box.current);
    return () => onUnder?.(null);
  }, [onUnder]);
  return (
    <div ref={box} className={`held ${stands}`} inert={stands !== 'is-shown' && stands !== 'is-over'}>
      {children}
    </div>
  );
}
