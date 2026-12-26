/* A problem's picture on the implementation: the screenshot, scrolled to the part marked. */
import { useState } from 'react';
import type { Finding, ReviewModel, Shot } from '../model.js';

/** Scrolls the picture, and nothing around it, to the mark. */
function reveal(mark: HTMLSpanElement | null) {
  const view = mark?.closest('.ck-image');
  if (mark && view) view.scrollTop = mark.offsetTop - view.clientHeight / 3;
}

export function ShotPicture({ model, shot, finding }: { model: ReviewModel; shot: Shot; finding: Finding }) {
  const [loaded, setLoaded] = useState(false);
  const picture = model.picture(shot);
  const { box } = finding;
  const share = (part: number, of: number) => `${(part / of) * 100}%`;
  return (
    <div className="ck-image">
      <div>
        <img
          src={picture.src}
          alt={`Screenshot: ${finding.message}`}
          width={picture.width}
          height={picture.height}
          onLoad={() => setLoaded(true)}
        />
        {box && (
          <span
            // Once the image has its height, the box is where it will stay.
            ref={loaded ? reveal : undefined}
            className="ck-mark"
            aria-hidden="true"
            style={{
              left: share(box.x, shot.width),
              top: share(box.y, shot.height),
              width: share(box.width, shot.width),
              height: share(box.height, shot.height),
            }}
          />
        )}
      </div>
    </div>
  );
}
