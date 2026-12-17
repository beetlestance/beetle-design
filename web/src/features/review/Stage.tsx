import type { ReactNode } from 'react';
import { BOARD_PREF, boardModes, modeOfPref, shownMode } from './compare/modes.js';
import { Diff } from './compare/Diff.js';
import { Swipe, type Side } from './compare/Swipe.js';
import { Figure, shotName } from './Figure.js';
import { FindingMarks, highlightNote } from './FindingMarks.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { labelOf, otherSkin } from './selection.js';
import { ShotImage } from './ShotImage.js';
import type { Compare, ViewPrefs } from './useViewPrefs.js';

/** Which comparison can be shown; a mode with nothing to compare falls back to beside the
    board, then to the shot alone. */
export function shownCompare(model: ReviewModel, shot: Shot, wanted: Compare): Compare {
  const options = boardModes(model.board(shot.case, shot.viewport) !== undefined, otherSkin(model, shot) !== undefined);
  return BOARD_PREF[shownMode(options, modeOfPref(wanted))];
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

/** What the screenshot's caption row says beyond the path and the dock: the linked finding, and
    "not scanned" (never left out: an unscanned shot is not a clean one). */
function shotAside(model: ReviewModel, shot: Shot, highlight: string | undefined): string | undefined {
  const parts = [highlightNote(model, shot, highlight), model.scanned(shot.id) ? undefined : 'not scanned'];
  return parts.filter(Boolean).join(' · ') || undefined;
}

/** The screenshot alone has no caption row unless there is something to note; in a pair,
    `caption` names the panel. */
function ShotFigure({ model, item, shot, prefs, highlight, pins, caption }: FigureProps & { caption?: string }) {
  const picture = model.picture(shot);
  return (
    <Figure box={picture} caption={caption} aside={shotAside(model, shot, highlight)}>
      <ShotImage
        key={picture.src}
        picture={picture}
        alt={`Screenshot of ${shotName(model, item, shot)}`}
        size={prefs.size}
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
      <Figure box={board} caption={item.board ? `Board · ${item.board}` : 'Board'}>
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

function Compared(props: FigureProps) {
  const { model, item, shot, prefs } = props;
  const mode = shownCompare(model, shot, prefs.compare);
  const board = model.board(shot.case, shot.viewport);
  const other = otherSkin(model, shot);
  if ((mode === 'swipe' || mode === 'diff') && board) return <WithBoard {...props} mode={mode} board={board} />;
  if (mode === 'board' && board) return <BesideBoard {...props} board={board} />;
  if (mode === 'skins' && other)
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
  return (
    <div className="rv-single">
      <ShotFigure {...props} />
    </div>
  );
}

function NoShot({ model, item }: { model: ReviewModel; item: Case }) {
  const missing = model.problemsOf(item.id).missing;
  return (
    <div className="stage-note">
      <p className="stage-title">No screenshot for this case</p>
      {missing.length > 0 ? (
        <p>
          Expected:{' '}
          {missing.map((m) => `${labelOf(model.skins, m.skin)} ${labelOf(model.viewports, m.viewport)}`).join(', ')}
        </p>
      ) : (
        <p>The case list expects no viewport for it.</p>
      )}
    </div>
  );
}

/** The canvas: the chosen surround, and the case's screenshot beside its board or other skin. */
export function Stage(props: Omit<FigureProps, 'shot'> & { shot: Shot | undefined }) {
  const { model, item, shot, prefs } = props;
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size}`}>
      {shot ? <Compared {...props} shot={shot} /> : <NoShot model={model} item={item} />}
    </div>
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
