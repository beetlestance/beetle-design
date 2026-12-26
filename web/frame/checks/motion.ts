/* Speeds and easings where something moves (an animation or a transition) that no token gives.
   What is not written is not judged: no time, and the easing a browser starts with. */
import { styleOf } from './measures.js';

/** The tokens' times and easings, as the browser computes them. */
export interface Timings {
  times: Set<string>;
  easings: Set<string>;
}

export const noTimings = (): Timings => ({ times: new Set(['0s']), easings: new Set(['ease']) });

/** Takes one token that is neither a colour nor a length, through the same probe. */
export function addTiming(probe: HTMLElement, value: string, { times, easings }: Timings) {
  if (CSS.supports('transition-duration', value)) {
    probe.style.transitionDuration = value;
    times.add(getComputedStyle(probe).transitionDuration);
  } else if (CSS.supports('transition-timing-function', value)) {
    probe.style.transitionTimingFunction = value;
    easings.add(getComputedStyle(probe).transitionTimingFunction);
  }
}

/** A computed list's values; `cubic-bezier()` holds commas of its own. */
const listed = (value: string) => value.split(/,(?![^(]*\))/).map((v) => v.trim());

interface Motion {
  times: string[];
  easings: string[];
}

function motionOf(s: CSSStyleDeclaration): Motion[] {
  const out: Motion[] = [];
  if (s.animationName !== 'none')
    out.push({
      times: [s.animationDuration, s.animationDelay],
      easings: [s.animationTimingFunction],
    });
  if (listed(s.transitionDuration).some((v) => v !== '0s'))
    out.push({
      times: [s.transitionDuration, s.transitionDelay],
      easings: [s.transitionTimingFunction],
    });
  return out;
}

export function motionDrift(el: Element, { times, easings }: Timings): [string, string][] {
  const moving = motionOf(styleOf(el));
  const off = (values: string[], known: Set<string>) => values.flatMap(listed).find((v) => !known.has(v));
  const used: [string, string | undefined][] = [
    [
      'motion speed',
      off(
        moving.flatMap((m) => m.times),
        times,
      ),
    ],
    [
      'easing',
      off(
        moving.flatMap((m) => m.easings),
        easings,
      ),
    ],
  ];
  return used.flatMap(([what, value]) => (value === undefined ? [] : [[what, value]]));
}
