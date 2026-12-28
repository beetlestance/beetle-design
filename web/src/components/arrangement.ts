/* The three arrangements, by the width there is. Wide: list, picture and comments side by side.
   Medium: list and picture, comments under the picture. Upright (a tablet held upright): as
   medium, with the bars on two lines. Below 768 px there is only components/TooSmall.tsx.

   These are the only width limits. A stylesheet asks for them in a container query of `screen`
   (`.rv` and `.screen`, styles/frame.css), which cannot read a variable, so it writes the two
   numbers: (width >= 1240px), (width < 1240px), (width < 1000px). */
export const WIDE_FROM = 1240;
export const MEDIUM_FROM = 1000;

/** Below the wide arrangement two pages compared stand one above the other, as the stylesheets do. */
export const isStacked = () => window.matchMedia(`(max-width: ${WIDE_FROM - 0.02}px)`).matches;
