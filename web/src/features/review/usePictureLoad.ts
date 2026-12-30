import { useState } from 'react';
import { remember, seen } from '../../components/pictures.js';
import type { Picture } from './model.js';

interface Load {
  picture: Picture;
  /** Decoded: it covers what stood in for it. */
  ready: boolean;
  failed: boolean;
  /** The picture on view before, of the same size: it stays until this one is ready. */
  held?: Picture | undefined;
}

const begin = (picture: Picture, held?: Picture): Load => ({ picture, ready: false, failed: false, held });

const sameSize = (a: Picture, b: Picture) => a.width === b.width && a.height === b.height;

/** What stands in for `next`: the picture on view, or what that one was still waiting under. */
function heldFor(next: Picture, { picture, ready, held }: Load) {
  const shown = ready ? picture : held;
  return shown && sameSize(shown, next) ? shown : undefined;
}

/** How far a picture has come. What stands in for it leaves once it is decoded, not once it is loaded:
    between the two there is nothing to draw. */
export function usePictureLoad(picture: Picture) {
  const [kept, setLoad] = useState(() => begin(picture));
  let load = kept;
  if (kept.picture.src !== picture.src) {
    load = begin(picture, heldFor(picture, kept));
    setLoad(load);
  }
  const become = (change: Partial<Load>) =>
    setLoad((now) => (now.picture.src === picture.src ? { ...now, ...change } : now));
  const arrived = (image: HTMLImageElement) => {
    const come = () => {
      remember(picture.src);
      become({ ready: true, held: undefined });
    };
    void image.decode().then(come, come);
  };
  return {
    ...load,
    // One shown before can be drawn at once, over whatever stands in for it.
    visible: load.ready || seen(picture.src),
    arrived,
    fail: () => become({ failed: true }),
    retry: () => setLoad(begin(picture)),
  };
}
