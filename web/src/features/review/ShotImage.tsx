import { useState, type ReactNode } from 'react';
import type { Picture } from './model.js';
import type { Size } from './useViewPrefs.js';
import { remember, seen } from '../../components/pictures.js';
import { Message } from '../../components/Message.js';

/** One image at review size. The box keeps the image's aspect ratio (`--w` and `--h`, set by the
    figure), so nothing moves when the image arrives; the thumbnail shows until it has loaded.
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
  // One shown before is drawn in the same frame, as when the stage is laid out another way.
  const [before] = useState(() => seen(picture.src));
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(before ? 'ready' : 'loading');
  const [thumbFailed, setThumbFailed] = useState(false);
  if (state === 'failed')
    return (
      <div className={`shot-box size-${size} stage-note`}>
        <Message
          small={!alone}
          art="noload"
          role="alert"
          title="The image could not be loaded"
          actions={
            <button type="button" className="btn" onClick={() => setState('loading')}>
              Retry
            </button>
          }
        >
          <p>The rest of the revision is unaffected.</p>
        </Message>
      </div>
    );
  return (
    <div className={`shot-box size-${size}`} aria-busy={state === 'loading'}>
      {picture.thumbnail && state === 'loading' && !thumbFailed && (
        <img className="shot-thumb" src={picture.thumbnail} alt="" onError={() => setThumbFailed(true)} />
      )}
      <img
        className={`shot-full ${state === 'ready' ? 'is-ready' : ''}`}
        src={picture.src}
        alt={alt}
        width={picture.width}
        height={picture.height}
        decoding={before ? 'sync' : 'async'}
        onLoad={() => {
          remember(picture.src);
          setState('ready');
        }}
        onError={() => setState('failed')}
      />
      {children}
    </div>
  );
}
