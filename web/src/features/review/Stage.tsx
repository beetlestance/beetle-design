import type { ReactNode } from 'react';
import { BOARD_PREF, MODE_ORDER, modeOfPref, shownMode } from './compare/modes.js';
import { Diff } from './compare/Diff.js';
import { Swipe, type Side } from './compare/Swipe.js';
import { Figure, shotName } from './Figure.js';
import { FindingMarks, highlightNote } from './FindingMarks.js';
import { cssSize, type Case, type ReviewModel, type Shot } from './model.js';
import { labelOf, otherSkin } from './selection.js';
import { EvidenceStage } from './EvidenceStage.js';
import { ShotImage } from './ShotImage.js';
import { ShotCaption } from './ShotCaption.js';
import { clearedOn } from './revisions.js';
import { missingSkin, stageModes } from './stageModes.js';
import type { Compare, ViewPrefs } from './useViewPrefs.js';
import { Message } from '../../components/Message.js';

/** Which comparison can be shown; a mode with nothing to compare falls back to beside the
    board, then to the shot alone. */
export function shownCompare(model: ReviewModel, shot: Shot, wanted: Compare): Compare {
  return BOARD_PREF[shownMode(stageModes(model, shot), modeOfPref(wanted))];
}

interface FigureProps {
  model: ReviewModel;
  item: Case;
  shot: Shot;
  prefs: ViewPrefs;
  highlight?: string | undefined;
  /** Comment pins over the main screenshot; `place` is whether a click there pins a new one. */
  pins?: ((place: boolean) => ReactNode) | undefined;
}

/** The screenshot alone has the caption a live design has; in a pair, `caption` names the panel.
    That a screenshot was not scanned is said in Findings. */
function ShotFigure({ model, item, shot, prefs, highlight, pins, caption }: FigureProps & { caption?: string }) {
  const picture = model.picture(shot);
  const note = highlightNote(model, shot, highlight);
  const alone = caption === undefined;
  const head = alone ? <ShotCaption model={model} item={item} shot={shot} note={note} /> : undefined;
  return (
    <Figure box={cssSize(picture)} head={head} caption={caption} aside={note}>
      <ShotImage
        key={picture.src}
        picture={picture}
        alt={`Screenshot of ${shotName(model, item, shot)}`}
        size={prefs.size}
        alone={alone}
      >
        <FindingMarks model={model} shot={shot} highlight={highlight} />
        {pins?.(true)}
      </ShotImage>
    </Figure>
  );
}

/** Swipe or Diff with the board: the board on the left of the handle, the screenshot on its right. */
function WithBoard(
  props: FigureProps & { mode: 'swipe' | 'diff'; board: NonNullable<ReturnType<ReviewModel['board']>> },
) {
  const { model, item, shot, prefs, pins, mode, board } = props;
  const name = item.board ?? item.title;
  const left: Side = {
    picture: board,
    label: 'Board',
    alt: `Board ${name}, ${labelOf(model.viewports, shot.viewport)}`,
  };
  const right: Side = {
    picture: model.picture(shot),
    label: 'Screenshot',
    alt: `Screenshot of ${shotName(model, item, shot)}`,
  };
  return (
    <div className="rv-single">
      {mode === 'diff' ? (
        <Diff after={right} before={left} size={prefs.size} />
      ) : (
        <Swipe left={left} right={right} size={prefs.size} overlay={pins?.(false)} />
      )}
    </div>
  );
}

/** Beside the board: the screenshot, then the board. */
function BesideBoard(props: FigureProps & { board: NonNullable<ReturnType<ReviewModel['board']>> }) {
  const { model, item, shot, prefs, board } = props;
  const name = item.board ?? item.title;
  return (
    <div className="rv-pair">
      <ShotFigure {...props} caption="Screenshot" />
      <Figure box={cssSize(board)} caption={item.board ? `Board · ${item.board}` : 'Board'}>
        <ShotImage
          key={board.src}
          picture={board}
          alt={`Board ${name}, ${labelOf(model.viewports, shot.viewport)}`}
          size={prefs.size}
        />
      </Figure>
    </div>
  );
}

/** The skin a shot is missing in, beside the shot: "Missing in dark · light has it". */
function MissingBeside(props: FigureProps & { skin: string }) {
  const { model, shot, skin } = props;
  const text = `Missing in ${labelOf(model.skins, skin)} · ${labelOf(model.skins, shot.skin)} has it`;
  return (
    <div className="rv-pair">
      <ShotFigure {...props} caption={labelOf(model.skins, shot.skin)} />
      <Figure box={cssSize(model.picture(shot))} caption={labelOf(model.skins, skin)}>
        <div className="shot-box stage-note">
          <Message small>
            <p>{text}</p>
          </Message>
        </div>
      </Figure>
    </div>
  );
}

/** A shot with its failed comparison's images compares with those; any other with its board or skin. */
function Compared(props: FigureProps) {
  const { model, shot, prefs } = props;
  const evidence = model.evidence(shot);
  if (!evidence?.actual) return <WithBoardOrSkin {...props} />;
  const mode = shownCompare(model, shot, prefs.compare);
  const key = MODE_ORDER.find((m) => BOARD_PREF[m] === mode) ?? 'beside';
  return <EvidenceStage {...props} actual={evidence.actual} diff={evidence.diff} mode={key} />;
}

/** Both skins: the shot beside its other skin, or beside the skin that is missing it. */
function BothSkins(props: FigureProps) {
  const { model, item, shot, prefs } = props;
  const other = otherSkin(model, shot);
  const missing = other ? undefined : missingSkin(model, shot);
  if (missing) return <MissingBeside {...props} skin={missing.skin} />;
  if (!other) return <Alone {...props} />;
  return (
    <div className="rv-pair">
      {/* Both skins shows the pins but takes none (comparison plan, step 4). */}
      <ShotFigure
        {...props}
        caption={labelOf(model.skins, shot.skin)}
        pins={props.pins && (() => props.pins?.(false))}
      />
      <ShotFigure model={model} item={item} shot={other} prefs={prefs} caption={labelOf(model.skins, other.skin)} />
    </div>
  );
}

const Alone = (props: FigureProps) => (
  <div className="rv-single">
    <ShotFigure {...props} />
  </div>
);

function WithBoardOrSkin(props: FigureProps) {
  const { model, shot, prefs } = props;
  const mode = shownCompare(model, shot, prefs.compare);
  const board = model.board(shot.case, shot.viewport);
  if (mode === 'skins') return <BothSkins {...props} />;
  if ((mode === 'swipe' || mode === 'diff') && board) return <WithBoard {...props} mode={mode} board={board} />;
  if (mode === 'board' && board) return <BesideBoard {...props} board={board} />;
  return <Alone {...props} />;
}

interface NoShotProps {
  model: ReviewModel;
  item: Case;
  /** Opens the state after this one; left out at the last. */
  onNext?: (() => void) | undefined;
}

function NoShot({ model, item, onNext }: NoShotProps) {
  const { missing, notCaptured } = model.problemsOf(item.id);
  const expected = missing
    .map((m) => `${labelOf(model.skins, m.skin)} ${labelOf(model.viewports, m.viewport)}`)
    .join(', ');
  const none = missing.length > 0 ? `Expected: ${expected}` : 'The case list expects no viewport for it.';
  return (
    <div className="stage-note">
      <Message
        art="empty"
        title="No screenshot for this case"
        actions={
          onNext && (
            <button type="button" className="btn" onClick={onNext}>
              Next case
            </button>
          )
        }
      >
        <p>{notCaptured !== undefined ? `Not captured: ${notCaptured}` : none}</p>
      </Message>
    </div>
  );
}

/** The canvas: the chosen surround, and the case's screenshot beside its board or other skin. */
export function Stage(props: Omit<FigureProps, 'shot'> & { shot: Shot | undefined; onNext?: NoShotProps['onNext'] }) {
  const { model, item, shot, prefs } = props;
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size}`}>
      {shot ? <Compared {...props} shot={shot} /> : <NoShot model={model} item={item} onNext={props.onNext} />}
    </div>
  );
}

/** In place of the screenshot of a version whose pictures were cleared. */
export function PicturesCleared({ at, surround }: { at: string; surround: string }) {
  return (
    <StageNote surround={surround}>
      <Message art="empty" title={`Its pictures ${clearedOn(at)}`}>
        <p>The version, its comments and decisions stay.</p>
      </Message>
    </StageNote>
  );
}

/** A message in the empty stage: loading, no revision, unknown case. */
export function StageNote({ surround, children }: { surround: string; children: ReactNode }) {
  return (
    <div className={`rv-stage surround-${surround}`}>
      <div className="stage-note">{children}</div>
    </div>
  );
}
