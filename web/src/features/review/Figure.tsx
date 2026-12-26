import type { CSSProperties, ReactNode } from 'react';
import type { Case, ReviewModel, Shot } from './model.js';
import { labelOf } from './selection.js';

/** Captions sit on their own line above each image, never on it: the top of a screen is
    exactly what is under review. In a pair a caption names which panel is which, and a size that
    differs. `box` is
    the image's size; `common`, when given, is the size both images of a comparison are scaled
    by, so they share one scale. */
export function Figure(props: {
  box: { width: number; height: number };
  common?: { width: number; height: number } | undefined;
  caption?: ReactNode;
  aside?: string | undefined;
  /** At the caption's right: what the comparison found. */
  note?: ReactNode;
  /** A caption of its own, in place of all the above. */
  head?: ReactNode;
  children: ReactNode;
}) {
  const { box, common, caption, aside, note, head, children } = props;
  // The figure's width comes from the image's own size, so the caption is as wide as the image.
  const size = {
    '--w': box.width,
    '--h': box.height,
    ...(common && { '--cw': common.width, '--ch': common.height }),
  } as CSSProperties;
  return (
    <figure className="rv-fig" style={size}>
      {head}
      {!head && (caption || aside || note) && (
        <figcaption>
          <span>{caption}</span>
          {aside && <span className="dim">{aside}</span>}
          {note}
        </figcaption>
      )}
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
