import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BoxDetails } from './BoxDetails.js';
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

/** The box's target: centred on it and at least 24 px each way, so a small box stays easy to hit
    (WCAG 2.5.8); the outline itself is drawn at the box's exact size. */
const hit = (box: NonNullable<Finding['box']>, shot: Shot): CSSProperties => ({
  left: `${((box.x + box.width / 2) / shot.width) * 100}%`,
  top: `${((box.y + box.height / 2) / shot.height) * 100}%`,
  width: `max(24px, ${(box.width / shot.width) * 100}%)`,
  height: `max(24px, ${(box.height / shot.height) * 100}%)`,
});

/** The shot's finding boxes, in screenshot pixels scaled to the shown size. The finding the link
    names is drawn stronger and scrolled into view. A click on a box opens its details beside it. */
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
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{ finding: Finding; box: HTMLElement }>();
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'center', inline: 'center' });
  }, [current]);
  const boxed = model.findingsOf(shot.id).filter((f) => f.box);
  const shown = boxed.slice(0, MAX_BOXES);
  if (current?.box && !shown.includes(current)) shown.push(current);
  return (
    <div className="shot-marks">
      {shown.map((f, i) => {
        const box = f.box as NonNullable<Finding['box']>;
        const state = `${f === current ? ' is-current' : ''}${open?.finding === f ? ' is-open' : ''}`;
        return (
          <span key={i} className="finding-mark">
            <span className={`finding-box${state}`} style={place(box, shot)} aria-hidden="true" />
            <button
              ref={f === current ? ref : undefined}
              type="button"
              className="finding-hit"
              style={hit(box, shot)}
              aria-label={`Finding ${f.rule}, ${f.impact}: details`}
              aria-expanded={open?.finding === f}
              onClick={(event) => setOpen({ finding: f, box: event.currentTarget })}
            />
          </span>
        );
      })}
      {open && <BoxDetails model={model} finding={open.finding} box={open.box} onClose={() => setOpen(undefined)} />}
    </div>
  );
}
