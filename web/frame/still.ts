/* A page that is only looked at does not move: what would end is shown ended, what would not is
   held where it begins. */

const endless = (animation: Animation) => animation.effect?.getComputedTiming().endTime === Infinity;

/** A reader sees a page once its entrances have played; an off-screen frame may never play them. */
export function settle(animations = document.getAnimations()) {
  for (const animation of animations) if (!endless(animation)) animation.finish();
}

type Lap = (name: string) => void;
export function hold(lap?: Lap) {
  // This first query can force style and layout. Only finishing an animation
  // can change the list before the second query.
  const animations = document.getAnimations();
  lap?.('animationQuery');
  if (animations.length) {
    settle(animations);
    for (const animation of document.getAnimations()) {
      if (!endless(animation)) continue;
      animation.pause();
      animation.currentTime = 0;
    }
  }
  // SVG's own animations are not among the document's.
  for (const svg of document.querySelectorAll('svg')) svg.pauseAnimations();
}

/** While the motion tools play a move, what starts is left to go. */
let tools = false;
export function conducting(on: boolean) {
  tools = on;
}

/** One pass for however many animations start together. */
let holding = false;
function started() {
  if (holding || tools) return;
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
let calming: HTMLStyleElement | undefined;

/** Play and Inspect read a design's motion as it is written: there what starts is held by hand. */
export function calmly(on: boolean) {
  if (calming) calming.disabled = !on;
}

export function calm() {
  const style = (calming = document.createElement('style'));
  style.textContent = `@layer bd-calm { @media (prefers-reduced-motion: reduce) { ${NO_MOTION} } }`;
  document.head.prepend(style);
  const moved = () => reduced() && started();
  for (const type of ['animationstart', 'transitionrun']) document.addEventListener(type, moved, true);
}

/** Stops transitions before a still page is drawn; `held`, called once it is, stops its animations,
    and those that start later. With reduced motion every page is held, but for one whose motion is
    `read` first. */
export function still(on: boolean, read = false): { held: (lap?: Lap) => void } {
  document.getElementById('bd-still')?.remove();
  document.removeEventListener('animationstart', started, true);
  const none = () => undefined;
  if (!on) return { held: reduced() && !read ? hold : none };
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

/** The viewer resizes the frame and asks at once; the new size arrives here a moment later. */
export async function sized(width: number) {
  // Browser zoom may round it a pixel off.
  const deadline = performance.now() + 1000;
  while (Math.abs(window.innerWidth - width) > 1) {
    if (performance.now() >= deadline)
      throw new Error(`the check frame is ${window.innerWidth} px wide, not ${width} px`);
    // Usually the next layout delivers the resize before the polling interval.
    // Keep the timer for browsers that suppress resize events in a hidden frame.
    await new Promise<void>((done) => {
      const finish = () => {
        clearTimeout(timer);
        window.removeEventListener('resize', finish);
        done();
      };
      const timer = setTimeout(finish, 25);
      window.addEventListener('resize', finish);
    });
  }
}
