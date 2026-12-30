/* Compare with design: the design's page, live, and the implementation's screenshot at the same
   width; beside each other, the screenshot alone, under a handle, or one fading over the other.
   Without a screenshot the design stays, and what is missing is said beside it. A picture that stands
   by itself takes comments; two laid over each other take none. */
import { useRef, useState, type ReactNode } from 'react';
import type { Anchor, Hit, Rect } from '../../../../frame/protocol.js';
import { anchorsOf, FrameMarks, type Marks } from '../../design/FrameMarks.js';
import { LiveFrame, type FrameResult } from '../../design/LiveFrame.js';
import { drawingOf, type Design, type Drawing } from '../../design/model.js';
import { SwipeHandle } from '../compare/SwipeHandle.js';
import type { Picture } from '../model.js';
import { SteadyPicture } from '../SteadyPicture.js';
import { usePictureLoad } from '../usePictureLoad.js';
import type { DesignSide } from './useAgainst.js';
import type { WithDesign } from './useWithDesign.js';
import { useBoardMoves } from '../../../components/boardMoves.js';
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
function Shot({ drawn, picture, takes = false }: { drawn: Drawn; picture: Picture; takes?: boolean }) {
  const load = usePictureLoad(picture);
  return (
    <div className="sd-pinned" style={{ aspectRatio: `${picture.width} / ${picture.height}` }}>
      <SteadyPicture load={load} alt={drawn.alt} />
      {takes && drawn.pins}
    </div>
  );
}

/** The screenshot over the design, right of the handle or see-through. */
function Over({ drawn, comparing }: { drawn: Drawn; comparing: WithDesign }) {
  const { mode, opacity, handle } = comparing;
  const swiping = mode === 'swipe';
  return (
    <>
      <div
        className="sd-over"
        data-over="shot"
        style={swiping ? { clipPath: `inset(0 0 0 ${handle.at}%)` } : { opacity }}
      >
        {drawn.picture && <Shot drawn={drawn} picture={drawn.picture} />}
      </div>
      {swiping && <SwipeHandle handle={handle} left="Design" right="Implementation" />}
    </>
  );
}

/** Nothing to swipe or fade without a screenshot: every mode then shows the design and, beside it,
    what is missing, so that neither hides the other. */
const wayOf = ({ picture }: Drawn, { mode }: WithDesign) => {
  if (mode === 'beside' || !picture) return 'pair';
  return mode === 'alone' ? 'alone' : 'over';
};

interface StageProps {
  drawn: Drawn;
  comparing: WithDesign;
  designCaption: ReactNode;
  implementationCaption: ReactNode;
  /** The combination on view, at the end of a pair's captions. */
  look: string;
  /** In the screenshot's place when there is none. */
  missing: ReactNode;
}

const figureOf = (way: string) => (way === 'pair' ? 'dz-fig' : 'dz-fig sd-one');

/** The design, with the screenshot over it when the two are laid over each other. */
function DesignFigure({ way, ...props }: StageProps & { way: string }) {
  const { drawn, comparing, designCaption, implementationCaption } = props;
  const size = sizeOf(drawn);
  const over = way === 'over';
  const swiping = over && comparing.mode === 'swipe';
  return (
    <figure className={figureOf(way)} style={{ width: size.width, display: way === 'alone' ? 'none' : undefined }}>
      <figcaption>
        {designCaption}
        {over && <span className="sd-right">{implementationCaption}</span>}
      </figcaption>
      <div
        className={swiping ? 'dz-fw cmp-swipe' : 'dz-fw'}
        data-board="design"
        data-w={drawn.width}
        style={size}
        {...(swiping ? comparing.handle.pointer : {})}
      >
        <Page
          key={`${drawn.side.version.id} ${drawn.side.look?.screen.id ?? ''}`}
          drawn={drawn}
          inert={way !== 'pair'}
        />
        {over && <Over {...{ drawn, comparing }} />}
      </div>
    </figure>
  );
}

function ShotFigure({ way, drawn, implementationCaption, look, missing }: StageProps & { way: string }) {
  const size = sizeOf(drawn);
  return (
    <figure className={figureOf(way)} style={{ width: size.width }}>
      <figcaption>
        {implementationCaption}
        {/* All or nothing: cut short, the combination would say less than the dock does. */}
        <span className="sd-look">
          <span className="dz-live">{look}</span>
        </span>
      </figcaption>
      <div className={drawn.picture ? 'dz-fw' : 'dz-fw sd-gap'} data-board="shot" data-w={drawn.width} style={size}>
        {drawn.picture ? <Shot drawn={drawn} picture={drawn.picture} takes /> : missing}
      </div>
    </figure>
  );
}

/** The design's page stays the same page however the two stand: it is not loaded again. */
export function AgainstStage(props: StageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const way = wayOf(props.drawn, props.comparing);
  useBoardMoves(stage, way);
  return (
    <div ref={stage} className={way === 'pair' ? 'sd-pairs' : 'sd-pairs is-one'}>
      <DesignFigure {...props} way={way} />
      {way !== 'over' && <ShotFigure {...props} way={way} />}
    </div>
  );
}
