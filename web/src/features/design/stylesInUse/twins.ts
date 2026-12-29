/* Near twins: two colours of the same use that a person cannot tell apart. The distance is that of
   OKLab, where 0.02 is about the least a person sees; how see-through they are must be as near. A
   pair of which both are tokens is the design's own choice and is left alone. */
import type { Value } from './inUse.js';

const NEAR = 0.02;

/** `#rrggbb` or `#rrggbbaa` as OKLab lightness and the two colour axes, and its opacity. */
function oklab(hex: string): number[] {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
    0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
    hex.length > 7 ? parseInt(hex.slice(7, 9), 16) / 255 : 1,
  ];
}

export function nearTwins(a: string, b: string): boolean {
  const [one, other] = [oklab(a), oklab(b)];
  const apart = Math.hypot(...[0, 1, 2].map((i) => (one[i] as number) - (other[i] as number)));
  return apart < NEAR && Math.abs((one[3] as number) - (other[3] as number)) <= NEAR;
}

/** Whether a token gives the value, written or not. */
const givenBy = ({ token, unwritten }: Value) => Boolean(token) || unwritten === true;

/** Each colour that is no token with the most used colour of its use that looks the same, the more
    used one first. `values` come most used first. */
export function twinsOf(values: readonly Value[]): [Value, Value][] {
  const out: [Value, Value][] = [];
  const paired = new Set<Value>();
  for (const [at, value] of values.entries()) {
    if (paired.has(value)) continue;
    const twin = values
      .slice(at + 1)
      .find(
        (other) => !paired.has(other) && !(givenBy(value) && givenBy(other)) && nearTwins(value.value, other.value),
      );
    if (!twin) continue;
    paired.add(value).add(twin);
    out.push([value, twin]);
  }
  return out;
}
