/* Thumbnails already shown, held so that a row scrolled back into view draws at once, without
   asking for them again. The ones shown longest ago go first. */
const HELD = 600;
const held = new Map<string, HTMLImageElement>();

export function holdPicture(image: HTMLImageElement): void {
  held.delete(image.src);
  held.set(image.src, image);
  const [oldest] = held.keys();
  if (held.size > HELD && oldest !== undefined) held.delete(oldest);
}
