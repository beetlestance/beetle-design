import type { CSSProperties, ReactNode } from 'react';
import { FindingMarks, highlightNote } from './FindingMarks.js';
import type { Case, Picture, ReviewModel, Shot } from './model.js';
import { labelOf, otherSkin } from './selection.js';
import { ShotImage } from './ShotImage.js';
import type { Compare, ViewPrefs } from './useViewPrefs.js';

/** Captions sit on their own line above each image, never on it: the top of a screen is
    exactly what is under review. */
function Figure(props: { picture: Picture; caption: string; aside?: string; children: ReactNode }) {
  const { picture, caption, aside, children } = props;
  // The figure's width comes from the image's own size, so the caption is as wide as the image.
  const size = { '--w': picture.width, '--h': picture.height } as CSSProperties;
  return (
    <figure className="rv-fig" style={size}>
      <figcaption>
        <span>{caption}</span>
        {aside && <span className="dim">{aside}</span>}
      </figcaption>
      {children}
    </figure>
  );
}

export function shotName(model: ReviewModel, item: Case, shot: Shot): string {
  const parts = [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant].filter(
    Boolean,
  );
  return `${item.title}: ${parts.join(', ')}`;
}

/** Which comparison can be shown; a mode with nothing to compare falls back to the shot alone. */
export function shownCompare(model: ReviewModel, shot: Shot, wanted: Compare): Compare {
  if (wanted === 'board' && model.board(shot.case, shot.viewport)) return 'board';
  if (wanted === 'skins' && otherSkin(model, shot)) return 'skins';
  return 'shot';
}

interface FigureProps {
  model: ReviewModel;
  item: Case;
  shot: Shot;
  prefs: ViewPrefs;
  highlight?: number | undefined;
  /** Laid over the main screenshot: comment pins. */
  overlay?: ReactNode;
}

function ShotFigure({ model, item, shot, prefs, highlight, overlay }: FigureProps) {
  const picture = model.picture(shot);
  const caption = `Screenshot · ${labelOf(model.skins, shot.skin)} · ${labelOf(model.viewports, shot.viewport)}`;
  const scan = model.scanned(shot.id) ? 'scanned' : 'not scanned';
  const note = highlightNote(model, shot, highlight);
  return (
    <Figure
      picture={picture}
      caption={shot.variant ? `${caption} · ${shot.variant}` : caption}
      aside={note ? `${note} · ${scan}` : scan}
    >
      <ShotImage
        key={picture.src}
        picture={picture}
        alt={`Screenshot of ${shotName(model, item, shot)}`}
        size={prefs.size}
      >
        <FindingMarks model={model} shot={shot} highlight={highlight} />
        {overlay}
      </ShotImage>
    </Figure>
  );
}

function Compared({ model, item, shot, prefs, highlight, overlay }: FigureProps) {
  const mode = shownCompare(model, shot, prefs.compare);
  const board = model.board(shot.case, shot.viewport);
  const other = otherSkin(model, shot);
  const main = (
    <ShotFigure model={model} item={item} shot={shot} prefs={prefs} highlight={highlight} overlay={overlay} />
  );
  if (mode === 'board' && board) {
    const name = item.board ?? item.title;
    return (
      <div className="rv-pair">
        {main}
        <Figure picture={board} caption={`Board · ${name}`}>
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
  if (mode === 'skins' && other)
    return (
      <div className="rv-pair">
        {main}
        <ShotFigure model={model} item={item} shot={other} prefs={prefs} />
      </div>
    );
  return <div className="rv-single">{main}</div>;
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
  const { model, item, shot, prefs, highlight, overlay } = props;
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size}`}>
      {shot ? (
        <Compared model={model} item={item} shot={shot} prefs={prefs} highlight={highlight} overlay={overlay} />
      ) : (
        <NoShot model={model} item={item} />
      )}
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
