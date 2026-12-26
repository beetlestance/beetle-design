/* A page that is only looked at does not move: what would end is shown ended, what would not is
   held where it begins. */

const endless = (animation: Animation) => animation.effect?.getComputedTiming().endTime === Infinity;

/** A reader sees a page once its entrances have played; an off-screen frame may never play them. */
export function settle() {
  for (const animation of document.getAnimations()) if (!endless(animation)) animation.finish();
}

export function hold() {
  settle();
  for (const animation of document.getAnimations()) {
    if (!endless(animation)) continue;
    animation.pause();
    animation.currentTime = 0;
  }
  // SVG's own animations are not among the document's.
  for (const svg of document.querySelectorAll('svg')) svg.pauseAnimations();
}

/** One pass for however many animations start together. */
let holding = false;
function started() {
  if (holding) return;
  holding = true;
  setTimeout(() => {
    holding = false;
    hold();
  });
}

const RULE = '*, *::before, *::after { transition: none !important }';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const NO_MOTION = `*, *::before, *::after, *::backdrop {
  transition: none !important;
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  scroll-behavior: auto !important;
}`;

/** A reader who asks for reduced motion sees none, whatever the design says: `!important` in a layer
    that comes first outranks the design's own. What no sheet outranks (a `style` attribute) is held
    as it starts. */
export function calm() {
  const style = document.createElement('style');
  style.textContent = `@layer bd-calm { @media (prefers-reduced-motion: reduce) { ${NO_MOTION} } }`;
  document.head.prepend(style);
  const moved = () => reduced() && started();
  for (const type of ['animationstart', 'transitionrun']) document.addEventListener(type, moved, true);
}

/** Stops transitions before a still page is drawn; `held`, called once it is, stops its animations,
    and those that start later. With reduced motion every page is held. */
export function still(on: boolean): { held: () => void } {
  document.getElementById('bd-still')?.remove();
  document.removeEventListener('animationstart', started, true);
  const none = () => undefined;
  if (!on) return { held: reduced() ? hold : none };
  const style = document.createElement('style');
  style.id = 'bd-still';
  style.textContent = RULE;
  document.head.append(style);
  document.addEventListener('animationstart', started, true);
  return { held: hold };
}

/** A font that never arrives is not waited for longer. */
const FONTS_MS = 3000;

/** Text measured before its font is ready has another size: waits for the fonts the page uses. */
export async function fontsReady(): Promise<void> {
  // Layout is what asks for a font.
  void document.body.offsetHeight;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((done) => {
    timer = setTimeout(done, FONTS_MS);
  });
  await Promise.race([document.fonts.ready, late]).finally(() => clearTimeout(timer));
}
