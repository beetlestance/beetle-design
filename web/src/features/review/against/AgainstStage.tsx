/* Compare with design: the design's page, live, and the implementation's screenshot at the same
   width; beside each other, the screenshot alone, under a slider, or one fading over the other.
   Without a screenshot the design stays, and what is missing is said beside it. */
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '../../../components/Icon.js';
import { LiveFrame, type FrameResult } from '../../design/LiveFrame.js';
import { drawingOf, type Design } from '../../design/model.js';
import type { Picture } from '../model.js';
import type { DesignSide } from './useAgainst.js';
import type { AgainstMode } from './useWithDesign.js';
import { Message } from '../../../components/Message.js';

export interface Drawn {
  design: Design;
  side: DesignSide;
  /** Undefined when there is no screenshot of this state. */
  picture: Picture | undefined;
  /** What the screenshot shows, for its text alternative. */
  alt: string;
  scale: number;
  /** The page's size, before the scale: the design viewport's width, and as tall as the taller side. */
  width: number;
  height: number;
}

const sizeOf = ({ width, height, scale }: Drawn) => ({ width: width * scale, height: height * scale });

function Page({ drawn, inert = false }: { drawn: Drawn; inert?: boolean }) {
  const { design, side, width, height, scale } = drawn;
  const [result, setResult] = useState<FrameResult>();
  if (!side.look)
    return (
      <Message small title="Nothing to compare with here">
        <p>{side.reason}</p>
      </Message>
    );
  const drawing = drawingOf(design, side.look);
  const failed = !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;
  return (
    <>
      {drawing.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={width}
          height={height}
          scale={scale}
          title={`Design ${side.label}, live`}
          still
          inert={inert}
          onResult={setResult}
        />
      )}
      {failed !== undefined && (
        <p className="dz-failnote" role="alert">
          {failed}
        </p>
      )}
    </>
  );
}

const Shot = ({ drawn }: { drawn: Drawn }) => (
  <img className="sd-shot" src={drawn.picture?.src} alt={drawn.alt} draggable={false} />
);

const KEYS: Record<string, (at: number) => number> = {
  ArrowLeft: (at) => at - 2,
  ArrowDown: (at) => at - 2,
  ArrowRight: (at) => at + 2,
  ArrowUp: (at) => at + 2,
  Home: () => 0,
  End: () => 100,
};

const within = (at: number) => Math.max(0, Math.min(100, at));

/** The design left of the handle, the screenshot right of it. */
function Swipe({ drawn }: { drawn: Drawn }) {
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(50);
  const move = (event: PointerEvent) => {
    const rect = box.current?.getBoundingClientRect();
    if (rect?.width) setAt(within(((event.clientX - rect.left) / rect.width) * 100));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    setAt((now) => within(step(now)));
  };
  return (
    <div ref={box} className="dz-fw" data-w={drawn.width} style={sizeOf(drawn)}>
      <Page drawn={drawn} inert />
      <div className="sd-over" style={{ clipPath: `inset(0 0 0 ${at}%)` }}>
        <Shot drawn={drawn} />
      </div>
      <div
        className="sd-catch"
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          handle.current?.focus();
          move(event);
        }}
        onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
      />
      <div
        ref={handle}
        className="sd-split"
        style={{ left: `${at}%` }}
        role="slider"
        tabIndex={0}
        aria-label="Design left of the line, implementation right of it"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(at)}
        aria-valuetext={`${Math.round(at)} % design`}
        onKeyDown={onKeyDown}
      >
        <span className="sd-knob" aria-hidden="true">
          <Icon name="prev" />
          <Icon name="next" />
        </span>
      </div>
    </div>
  );
}

export function AgainstStage(props: {
  drawn: Drawn;
  mode: AgainstMode;
  /** The screenshot's share while fading, 0 to 1. */
  opacity: number;
  designCaption: ReactNode;
  implementationCaption: ReactNode;
  /** The combination on view, at the end of a pair's captions. */
  look: string;
  /** In the screenshot's place when there is none. */
  missing: ReactNode;
}) {
  const { drawn, mode, opacity, designCaption, implementationCaption, look, missing } = props;
  const size = sizeOf(drawn);
  const key = `${drawn.side.version.id} ${drawn.side.look?.screen.id ?? ''}`;
  // Nothing to swipe or fade without a screenshot: every mode then shows the design and, beside it,
  // what is missing, so that neither hides the other.
  if (mode === 'beside' || !drawn.picture)
    return (
      <div className="sd-pairs">
        <figure className="dz-fig" style={{ width: size.width }}>
          <figcaption>{designCaption}</figcaption>
          <div className="dz-fw" data-w={drawn.width} style={size}>
            <Page key={key} drawn={drawn} />
          </div>
        </figure>
        <figure className="dz-fig" style={{ width: size.width }}>
          <figcaption>
            {implementationCaption}
            {/* All or nothing: cut short, the combination would say less than the dock does. */}
            <span className="sd-look">
              <span className="dz-live">{look}</span>
            </span>
          </figcaption>
          <div className={drawn.picture ? 'dz-fw' : 'dz-fw sd-gap'} data-w={drawn.width} style={size}>
            {drawn.picture ? <Shot drawn={drawn} /> : missing}
          </div>
        </figure>
      </div>
    );
  if (mode === 'alone')
    return (
      <figure className="dz-fig sd-one" style={{ width: size.width }}>
        <figcaption>
          {implementationCaption}
          <span className="sd-look">
            <span className="dz-live">{look}</span>
          </span>
        </figcaption>
        <div className="dz-fw" data-w={drawn.width} style={size}>
          <Shot drawn={drawn} />
        </div>
      </figure>
    );
  return (
    <figure className="dz-fig sd-one" style={{ width: size.width }}>
      <figcaption>
        {designCaption}
        <span className="sd-right">{implementationCaption}</span>
      </figcaption>
      {mode === 'swipe' ? (
        <Swipe key={key} drawn={drawn} />
      ) : (
        <div className="dz-fw" data-w={drawn.width} style={size}>
          <Page key={key} drawn={drawn} inert />
          <div className="sd-over" style={{ opacity }}>
            <Shot drawn={drawn} />
          </div>
        </div>
      )}
    </figure>
  );
}
