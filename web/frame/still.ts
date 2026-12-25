/* A page that is only looked at does not move: what would end is shown ended, what would not is
   held where it begins. */

const endless = (animation: Animation) => animation.effect?.getComputedTiming().endTime === Infinity;

/** A reader sees a page once its entrances have played; an off-screen frame may never play them. */
export function settle() {
  for (const animation of document.getAnimations()) if (!endless(animation)) animation.finish();
}

function hold() {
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

/** Stops transitions before the page is drawn; `held`, called once it is, stops its animations,
    and those that start later. */
export function still(on: boolean): { held: () => void } {
  document.getElementById('bd-still')?.remove();
  document.removeEventListener('animationstart', started, true);
  if (!on) return { held: () => undefined };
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
  await Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, FONTS_MS))]);
}
