import type { ReactNode } from 'react';
import type { Picture } from './model.js';
import type { Size } from './useViewPrefs.js';
import { SteadyPicture } from './SteadyPicture.js';
import { usePictureLoad } from './usePictureLoad.js';
import { Message } from '../../components/Message.js';

/** One image at review size. The box keeps the image's aspect ratio (`--w` and `--h`, set by the
    figure), so nothing moves when the image arrives. Without a `key` of its own, it goes from one picture to
    the next with the first in place until the second is there.
    `children` draw over the image, in the image's own proportions (finding boxes, comment pins). */
export function ShotImage(props: {
  picture: Picture;
  alt: string;
  size: Size;
  /** The one screenshot on the stage: a failure has room for the drawing. */
  alone?: boolean;
  children?: ReactNode;
}) {
  const { picture, alt, size, alone, children } = props;
  const load = usePictureLoad(picture);
  if (load.failed)
    return (
      <div className={`shot-box size-${size} stage-note`}>
        <Message
          small={!alone}
          art="noload"
          role="alert"
          title="The image could not be loaded"
          actions={
            <button type="button" className="btn" onClick={load.retry}>
              Retry
            </button>
          }
        >
          <p>The rest of the revision is unaffected.</p>
        </Message>
      </div>
    );
  return (
    <div className={`shot-box size-${size}`} aria-busy={!load.ready}>
      <SteadyPicture load={load} alt={alt} />
      {children}
    </div>
  );
}
