import type { BundleManifest } from '@beetle-design/contracts';
import { findingFinder, findingKeys } from '../src/features/review/findingKeys.js';

type Finding = BundleManifest['findings'][number];
type Box = NonNullable<Finding['box']>;

const finding = (change: Partial<Finding> = {}): Finding => ({
  shot: 's1',
  tool: 'axe',
  rule: 'color-contrast',
  impact: 'serious',
  message: 'Low contrast',
  ...change,
});

const keyOf = (f: Finding) => findingKeys([f]).get(f);
const box = (x: number, y: number, width = 192, height = 48): Box => ({ x, y, width, height });

describe('finding keys', () => {
  it('are eleven base-36 characters and the same on every build', () => {
    const key = keyOf(finding({ selector: '#pay' }));
    expect(key).toMatch(/^[0-9a-z]{11}$/);
    expect(keyOf(finding({ selector: '#pay' }))).toBe(key);
  });

  it('follow the selector when the manifest gives one, wherever the box moves', () => {
    const before = keyOf(finding({ selector: '#pay', box: box(40, 120) }));
    expect(keyOf(finding({ selector: '#pay', box: box(300, 900, 180, 60) }))).toBe(before);
    expect(keyOf(finding({ selector: '#pay' }))).toBe(before);
    expect(keyOf(finding({ selector: '#cancel', box: box(40, 120) }))).not.toBe(before);
    expect(keyOf(finding({ selector: '#pay', rule: 'region' }))).not.toBe(before);
    expect(keyOf(finding({ selector: '#pay', shot: 's2' }))).not.toBe(before);
  });

  it('round the box to a 16 px grid without a selector, so a small move still matches', () => {
    const before = keyOf(finding({ box: box(32, 112) }));
    expect(keyOf(finding({ box: box(35, 109, 196, 45) }))).toBe(before);
    expect(keyOf(finding({ box: box(64, 112) }))).not.toBe(before);
    expect(keyOf(finding())).not.toBe(before);
  });

  it('never mistake a selector for a box', () => {
    expect(keyOf(finding({ selector: '' }))).toBe(keyOf(finding()));
    expect(keyOf(finding({ selector: 'box:' }))).not.toBe(keyOf(finding()));
  });

  it('tell alike findings apart by their order: -2, -3', () => {
    const one = finding({ selector: '#pay', impact: 'minor' });
    const two = finding({ selector: '#pay', box: box(10, 10) });
    const three = finding({ selector: '#pay', message: 'Other' });
    const other = finding({ selector: '#cancel' });
    const keys = findingKeys([one, other, two, three]);
    const base = keys.get(one);
    expect(keys.get(two)).toBe(`${base}-2`);
    expect(keys.get(three)).toBe(`${base}-3`);
    expect(keys.get(other)).toMatch(/^[0-9a-z]{11}$/);
    const boxed = [finding({ box: box(32, 112) }), finding({ box: box(34, 114) })];
    const boxedKeys = findingKeys(boxed);
    expect(boxedKeys.get(boxed[1]!)).toBe(`${boxedKeys.get(boxed[0]!)}-2`);
  });

  describe('a link whose exact key is gone', () => {
    // x 23 rounds to grid step 1, x 25 to step 2: a 2 px move across a grid line.
    const linked = finding({ box: box(23, 112) });
    const link = keyOf(linked)!;

    it("takes the box finding of the same rule and shot nearest the key's box", () => {
      const moved = finding({ box: box(25, 112) });
      expect(keyOf(moved)).not.toBe(link);
      const far = finding({ box: box(41, 112) });
      const otherRule = finding({ rule: 'region', box: box(17, 112) });
      expect(findingFinder([far, otherRule, moved])(link)).toBe(moved);
    });

    it('takes the first in manifest order when two are equally near', () => {
      const right = finding({ box: box(25, 112) });
      const left = finding({ box: box(7, 112) });
      expect(findingFinder([right, left])(link)).toBe(right);
      expect(findingFinder([left, right])(link)).toBe(left);
    });

    it('still finds the exact key first', () => {
      const exact = finding({ box: box(23, 112), message: 'Exact' });
      expect(findingFinder([finding({ box: box(25, 112) }), exact])(link)).toBe(exact);
    });

    it('finds nothing more than 16 px away on any edge, or in another shot', () => {
      expect(findingFinder([finding({ box: box(60, 112) })])(link)).toBeUndefined();
      expect(findingFinder([finding({ box: box(25, 112, 240) })])(link)).toBeUndefined();
      expect(findingFinder([finding({ shot: 's2', box: box(25, 112) })])(link)).toBeUndefined();
    });

    it('keeps selector keys exact', () => {
      const named = keyOf(finding({ selector: '#pay', box: box(23, 112) }))!;
      expect(findingFinder([finding({ selector: '#cancel', box: box(23, 112) })])(named)).toBeUndefined();
      expect(findingFinder([finding({ box: box(23, 112) })])(named)).toBeUndefined();
      expect(findingFinder([finding({ selector: '#pay', box: box(25, 112) })])(link)).toBeUndefined();
    });
  });
});
