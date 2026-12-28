/* Compare with design: the design's page, live, and the implementation's screenshot at the same
   width; beside each other, the screenshot alone, under a handle, or one fading over the other.
   Without a screenshot the design stays, and what is missing is said beside it. A picture that stands
   by itself takes comments; two laid over each other take none. */
import { useState, type ReactNode } from 'react';
import type { Anchor, Hit, Rect } from '../../../../frame/protocol.js';
import { anchorsOf, FrameMarks, type Marks } from '../../design/FrameMarks.js';
import { LiveFrame, type FrameResult } from '../../design/LiveFrame.js';
import { drawingOf, type Design, type Drawing } from '../../design/model.js';
import { SwipeHandle } from '../compare/SwipeHandle.js';
import type { Picture } from '../model.js';
import type { DesignSide } from './useAgainst.js';
import type { WithDesign } from './useWithDesign.js';
import { Message } from '../../../components/Message.js';

/** Commenting on the design's page. */
export interface PageTalk {
  marks: Marks | undefined;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  /** Asks for the elements a comment can name, while one is being written. */
  onElements: ((anchors: Anchor[]) => void) | undefined;
}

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
  talk?: PageTalk | undefined;
  /** Comment pins over the screenshot, and the click that pins a new one. */
  pins?: ReactNode;
}

const sizeOf = ({ width, height, scale }: Drawn) => ({ width: width * scale, height: height * scale });

/** The pins over the design's page, and what its frame is asked for them. */
function talkProps(talk: PageTalk | undefined) {
  if (!talk) return {};
  const { marks, onPick, onElements } = talk;
  return { anchors: anchorsOf(marks), onPick, onElements };
}

const failureOf = (drawing: Drawing, result: FrameResult | undefined) => {
  if (!drawing.ok) return drawing.reason;
  return result && !result.ok ? result.reason : undefined;
};

/** Why there is no page: its own words where it has them, else the reason under a general title. */
const NoLook = ({ side }: { side: DesignSide }) => (
  <Message title={side.detail ? side.reason : 'Nothing to compare with here'}>
    <p>{side.detail ?? side.reason}</p>
  </Message>
);

function Page({ drawn, inert = false }: { drawn: Drawn; inert?: boolean }) {
  const { design, side, width, height, scale } = drawn;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const talk = inert ? undefined : drawn.talk;
  if (!side.look) return <NoLook side={side} />;
  const drawing = drawingOf(design, { ...side.look, pin: talk !== undefined });
  const failed = failureOf(drawing, result);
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
          onRects={setRects}
          {...talkProps(talk)}
        />
      )}
      {drawing.ok && talk?.marks && (
        <FrameMarks {...{ rects, scale, width, height }} marks={talk.marks} onSelect={talk.onSelect} />
      )}
      {failed !== undefined && (
        <p className="dz-failnote" role="alert">
          {failed}
        </p>
      )}
    </>
  );
}

/** `takes`: with its pins, where the screenshot stands by itself. The box is the picture's own size,
    since a taller design makes its frame taller. */
const Shot = ({ drawn, takes = false }: { drawn: Drawn; takes?: boolean }) => (
  <div className="sd-pinned">
    <img className="sd-shot" src={drawn.picture?.src} alt={drawn.alt} draggable={false} />
    {takes && drawn.pins}
  </div>
);

/** The design left of the handle, the screenshot right of it: the same swipe as between two versions. */
function Swipe({ drawn, handle }: { drawn: Drawn; handle: WithDesign['handle'] }) {
  return (
    <div className="dz-fw cmp-swipe" data-w={drawn.width} style={sizeOf(drawn)} {...handle.pointer}>
      <Page drawn={drawn} inert />
      <div className="sd-over" style={{ clipPath: `inset(0 0 0 ${handle.at}%)` }}>
        <Shot drawn={drawn} />
      </div>
      <SwipeHandle handle={handle} left="Design" right="Implementation" />
    </div>
  );
}

export function AgainstStage(props: {
  drawn: Drawn;
  comparing: WithDesign;
  designCaption: ReactNode;
  implementationCaption: ReactNode;
  /** The combination on view, at the end of a pair's captions. */
  look: string;
  /** In the screenshot's place when there is none. */
  missing: ReactNode;
}) {
  const { drawn, comparing, designCaption, implementationCaption, look, missing } = props;
  const { mode, opacity } = comparing;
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
            {drawn.picture ? <Shot drawn={drawn} takes /> : missing}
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
          <Shot drawn={drawn} takes />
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
        <Swipe key={key} drawn={drawn} handle={comparing.handle} />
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
