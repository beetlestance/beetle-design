/* How many check pages work at once. The pages share one browser process apart from the app's, so
   more of them mostly take turns on one processor. Measured in Chrome with a 16-screen design, two
   finish Checks' own pass about a fifth sooner and the content looks a little sooner; three and four
   gain little over that and hold more memory. */
const AT_ONCE = 2;

/** One on a small machine, a phone or a tablet. */
export function workers(): number {
  const { hardwareConcurrency: cores = 1, deviceMemory: memory = 8 } = navigator as Navigator & {
    deviceMemory?: number;
  };
  const small = cores < 4 || memory < 8 || window.matchMedia('(pointer: coarse)').matches;
  return small ? 1 : AT_ONCE;
}
