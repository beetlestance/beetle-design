import { useEffect, useRef, type CSSProperties } from 'react';
import type { Finding, ReviewModel, Shot } from './model.js';

/** Boxes drawn on one screenshot; more than this many are not drawn (the Findings list has all). */
const MAX_BOXES = 300;

/** The finding the link's key names, if this revision still has it on this shot. */
function highlighted(model: ReviewModel, shot: Shot, key: string | undefined): Finding | undefined {
  const finding = key === undefined ? undefined : model.findingByKey(key);
  return finding?.shot === shot.id ? finding : undefined;
}

/** A caption note for the linked finding: its rule, and whether it has a box to draw. A link to a
    finding this revision no longer has still opens the shot, and says so. */
export function highlightNote(model: ReviewModel, shot: Shot, key: string | undefined): string | undefined {
  if (key === undefined) return undefined;
  const finding = highlighted(model, shot, key);
  if (!finding) return 'The linked finding is not in this revision';
  return finding.box ? finding.rule : `${finding.rule} (no box)`;
}

const place = (box: NonNullable<Finding['box']>, shot: Shot): CSSProperties => ({
  left: `${(box.x / shot.width) * 100}%`,
  top: `${(box.y / shot.height) * 100}%`,
  width: `${(box.width / shot.width) * 100}%`,
  height: `${(box.height / shot.height) * 100}%`,
});

/** The shot's finding boxes, in screenshot pixels scaled to the shown size. The finding the link
    names is drawn stronger, named for assistive technology and scrolled into view. */
export function FindingMarks({
  model,
  shot,
  highlight,
}: {
  model: ReviewModel;
  shot: Shot;
  highlight?: string | undefined;
}) {
  const current = highlighted(model, shot, highlight);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'center', inline: 'center' });
  }, [current]);
  const boxed = model.findingsOf(shot.id).filter((f) => f.box && f !== current);
  return (
    <div className="shot-marks">
      {boxed
        .slice(0, MAX_BOXES)
        .map((f, i) =>
          f.box ? <div key={i} className="finding-box" style={place(f.box, shot)} aria-hidden="true" /> : null,
        )}
      {current?.box && (
        <div
          ref={ref}
          className="finding-box is-current"
          style={place(current.box, shot)}
          role="img"
          aria-label={`Finding ${current.rule}: ${current.message}`}
        />
      )}
    </div>
  );
}
