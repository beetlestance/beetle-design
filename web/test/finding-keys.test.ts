import type { BundleManifest } from '@beetle-design/contracts';
import { findingKeys } from '../src/features/review/findingKeys.js';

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
});
