/* A motion's times and easing as the reader is told them, each called by a token only where the style
   names one that gives it: values are compared as the browser computes them. */
import { addTiming, noTimings } from './checks/motion.js';
import { resolved } from './checks/tokens.js';
import type { MotionValue } from './motion-protocol.js';
import type { LoadPayload } from './protocol.js';

/** Computed value → the tokens that give it. */
type Names = Map<string, string[]>;

export interface Tokens {
  times: Names;
  easings: Names;
}

export function timingTokens({ tokens, skin }: LoadPayload): Tokens {
  const out: Tokens = { times: new Map(), easings: new Map() };
  const probe = document.createElement('span');
  document.body.append(probe);
  for (const [name, value] of resolved({ ...tokens.all, ...tokens.skins[skin] })) {
    const found = noTimings();
    addTiming(probe, value, found);
    const add = (to: Names, computed: Set<string>, none: string) => {
      for (const one of computed) if (one !== none) to.set(one, [...(to.get(one) ?? []), name.replaceAll('.', '-')]);
    };
    add(out.times, found.times, '0s');
    // `ease` is what a browser starts with, and is listed for every token: its name only where the
    // token says it.
    add(out.easings, found.easings, value.trim() === 'ease' ? '' : 'ease');
  }
  probe.remove();
  return out;
}

const pick = (names: string[] | undefined, written: ReadonlySet<string>) =>
  names?.find((name) => written.has(name)) ?? null;

/** `written` holds the variables the style names, without their dashes. */
export function timeValue(ms: number, tokens: Tokens, written: ReadonlySet<string>): MotionValue {
  const token = pick(tokens.times.get(`${ms / 1000}s`), written);
  const loose = !tokens.times.has(`${ms / 1000}s`) && ms > 0 && tokens.times.size > 0;
  return { said: `${Math.round(ms)} ms`, token, loose };
}

export function easingValue(easing: string, tokens: Tokens, written: ReadonlySet<string>): MotionValue {
  const token = pick(tokens.easings.get(easing), written);
  const loose = !tokens.easings.has(easing) && easing !== 'linear' && easing !== 'ease' && tokens.easings.size > 0;
  return { said: easing, token, loose };
}
