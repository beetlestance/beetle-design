/* A drawing is measured with its pictures in it, so those written `loading="lazy"` are fetched too
   (seen.ts, shown.ts). Which ones the author wrote so is kept here, for the checks to judge by
   (checks/built.ts). */
const lazy = new WeakSet<HTMLImageElement>();

export function fetchNow(image: HTMLImageElement) {
  if (image.loading === 'lazy') lazy.add(image);
  image.loading = 'eager';
}

export const writtenLazy = (image: HTMLImageElement) => image.loading === 'lazy' || lazy.has(image);
