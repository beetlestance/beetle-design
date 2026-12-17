import { useState, type ReactNode } from 'react';
import type { Picture } from './model.js';
import type { Size } from './useViewPrefs.js';

/** One image at review size. The box keeps the image's aspect ratio (`--w` and `--h`, set by the
    figure), so nothing moves when the image arrives; the thumbnail shows until it has loaded.
    `children` draw over the image, in the image's own proportions (finding boxes, comment pins). */
export function ShotImage(props: { picture: Picture; alt: string; size: Size; children?: ReactNode }) {
  const { picture, alt, size, children } = props;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [thumbFailed, setThumbFailed] = useState(false);
  if (state === 'failed')
    return (
      <div className={`shot-box size-${size} is-failed`} role="alert">
        <p>
          <b>The image could not be loaded</b>
          <span>{picture.file}</span>
          <span className="dim">
            The image did not load or is not a valid image. The rest of the revision is unaffected.
          </span>
        </p>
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
        decoding="async"
        onLoad={() => setState('ready')}
        onError={() => setState('failed')}
      />
      {children}
    </div>
  );
}
