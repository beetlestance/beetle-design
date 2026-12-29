/* Pictures that arrive late: the place keeps its size and a quiet fill until the picture is decoded,
   then it comes in, those arriving close together at once. One shown before is just there. */
import { animate } from 'motion/mini';
import type { SyntheticEvent } from 'react';
import { atOnce, EASE, seconds } from './motion.js';

/** Long enough to take in the neighbours of a picture, short enough not to be waited for. */
const TOGETHER = 60;

const shown = new Set<string>();
let arriving: HTMLImageElement[] = [];

function reveal() {
  const images = arriving;
  arriving = [];
  for (const image of images) image.style.removeProperty('opacity');
  if (atOnce()) return;
  animate(
    images.filter((image) => image.isConnected),
    { opacity: [0, 1] },
    { duration: seconds('short'), ease: [...EASE] },
  );
}

/** Shown before, on this page: it can be asked for in the same draw. */
export const seen = (src: string) => shown.has(src);
export const remember = (src: string) => void shown.add(src);

/** Before a source is set on `image`: whether it has to come in, or is there at once. */
export function expect(image: HTMLImageElement, src: string): void {
  const known = shown.has(src);
  image.decoding = known ? 'sync' : 'async';
  if (known) image.style.removeProperty('opacity');
  else image.style.opacity = '0';
}

/** As a picture loads. */
export function arrived({ currentTarget: image }: SyntheticEvent<HTMLImageElement>): void {
  const src = image.getAttribute('src');
  if (src === null || image.style.opacity !== '0') return;
  const come = () => {
    shown.add(src);
    if (arriving.push(image) === 1) setTimeout(reveal, TOGETHER);
  };
  void image.decode().then(come, come);
}

/** For an `img` whose source React sets. */
export const late = (src: string) => ({
  ref: (image: HTMLImageElement | null) => void (image && expect(image, src)),
  onLoad: arrived,
});
