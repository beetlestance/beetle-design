/* Thumbnails already shown, held so that a row scrolled back into view draws at once, without
   asking for them again. The ones shown longest ago go first. */
const HELD = 600;
const held = new Map<string, HTMLImageElement>();

export function holdPicture(image: HTMLImageElement): void {
  const { src } = image;
  let copy = held.get(src);
  // A copy of its own: holding the grid's element would hold its whole removed row with it.
  if (!copy) {
    copy = new Image();
    copy.src = src;
  }
  held.delete(src);
  held.set(src, copy);
  const [oldest] = held.keys();
  if (held.size > HELD && oldest !== undefined) held.delete(oldest);
}
