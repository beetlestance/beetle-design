/* Swipe and Difference over live designs: two pages in one page area at one scale, the later one
   over the earlier. Swipe clips the top page at the handle; Difference shows the
   later page, faint once something differs, with what differs in one colour over it. Both are only looked at: neither page takes the pointer. */
import type { CSSProperties, ReactNode } from 'react';
import { SwipeHandle, useSwipeHandle } from '../review/compare/SwipeHandle.js';
import { ComparedPage, type ComparedSide } from './CompareFigure.js';
import type { Design } from './model.js';
import type { BoardZoom } from './useBoardZoom.js';
import { useFit } from './useFit.js';
import { useLooks } from './useLooks.js';

export interface OverlaySide extends ComparedSide {
  /** "Before · v1", "Today’s design". */
  name: string;
}

export interface OverlayProps {
  way: 'swipe' | 'diff';
  before: OverlaySide;
  after: OverlaySide;
  viewport: Design['file']['viewports'][number];
  zoom: BoardZoom;
  /** What is shown besides, after the two names: the screen and state. */
  what?: string | undefined;
  /** At the end of the caption. */
  note?: ReactNode;
}

function Layer(props: { side: OverlaySide; viewport: OverlayProps['viewport']; scale: number; style?: CSSProperties }) {
  const { side, style, ...at } = props;
  const { name, ...page } = side;
  return (
    <div className="lo-layer" style={style}>
      <ComparedPage {...page} {...at} title={`${name}, live design`} inert />
    </div>
  );
}

/** The later page, and over it what differs from the earlier one, once both have been measured. */
function Difference({ before, after, viewport, scale }: Omit<OverlayProps, 'way' | 'zoom'> & { scale: number }) {
  const { look } = after;
  const own = [look?.screen.id, look?.state.id, look?.profile, look?.skin, viewport.id].join(' ');
  const looks = useLooks(after.combo ?? own);
  const measured = (label: 'before' | 'after', side: OverlaySide): OverlaySide => ({
    ...side,
    // An outline on both pages would cancel itself out.
    anchor: undefined,
    combo: looks.combo,
    onLook: (elements, of) => {
      looks.report(label)(elements, of);
      side.onLook?.(elements, of);
    },
  });
  const at = { viewport, scale };
  return (
    <>
      <Layer side={{ ...after, anchor: undefined, onLook: undefined }} {...at} />
      <div className="lo-marks">
        <div className="lo-blend">
          <Layer side={measured('before', before)} {...at} />
          <Layer side={measured('after', after)} {...at} />
        </div>
        <div className="lo-ink" />
      </div>
      {looks.items && <span hidden className={looks.items.length ? 'lo-found is-some' : 'lo-found'} />}
    </>
  );
}

function Swiped({ before, after, handle, ...at }: SwipedProps) {
  return (
    <>
      <Layer side={before} {...at} />
      <Layer side={after} {...at} style={{ clipPath: `inset(0 0 0 ${handle.at}%)` }} />
      <SwipeHandle handle={handle} left={before.name} right={after.name} />
    </>
  );
}

interface SwipedProps extends Pick<OverlayProps, 'before' | 'after' | 'viewport'> {
  scale: number;
  handle: ReturnType<typeof useSwipeHandle>;
}

export function LiveOverlay({ way, before, after, viewport, zoom, what, note }: OverlayProps) {
  const { ref, ...fit } = useFit(viewport.width, viewport.height);
  const scale = zoom.scaleOf(fit);
  const handle = useSwipeHandle(50);
  const size = { width: viewport.width * scale, height: viewport.height * scale };
  const swipe = way === 'swipe';
  const said = swipe ? `Swipe · ${before.name} and ${after.name}` : `Difference · ${after.name} against ${before.name}`;
  const pages = { before, after, viewport, scale };
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: size.width }}>
        <figcaption>
          <span className="dz-cap">{what ? `${said} · ${what}` : said}</span>
          <span className="dz-live">{note}</span>
        </figcaption>
        {/* The pointer drags the handle anywhere on the pages; the keyboard uses the handle itself. */}
        <div
          className={swipe ? 'dz-fw lo-box cmp-swipe' : 'dz-fw lo-box is-diff'}
          data-w={viewport.width}
          style={size}
          {...(swipe ? handle.pointer : {})}
        >
          {swipe ? <Swiped {...pages} handle={handle} /> : <Difference {...pages} />}
        </div>
      </figure>
    </div>
  );
}
