import type { BundleManifest } from '@beetle-design/contracts';

type Finding = BundleManifest['findings'][number];

/** A 53-bit string hash (cyrb53): short, quick and synchronous, so keys need no Web Crypto. */
function hash53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Boxes are compared on a 16 px grid, so a box that moves or grows by a few pixels in a later
    revision is still the same finding. */
const GRID = 16;
const snap = (n: number) => Math.round(n / GRID);

/** What makes a finding the same finding in a later revision: its rule, its shot, and the element
    it names (`selector`); without a selector, its box on the grid. */
function identity(f: Finding): string {
  const box = f.box ? [f.box.x, f.box.y, f.box.width, f.box.height].map(snap).join(',') : '';
  const where = f.selector ? `selector:${f.selector}` : `box:${box}`;
  return [f.rule, f.shot, where].join('\u0000');
}

/** A stable key for every finding, its id in links (`finding=`). Eleven base-36 characters, so it
    never reads as an old manifest index. Findings alike in rule, shot and place are told apart
    by their order: the second gets `-2`, the third `-3`. */
export function findingKeys(findings: Finding[]): Map<Finding, string> {
  const keys = new Map<Finding, string>();
  const used = new Set<string>();
  for (const finding of findings) {
    const base = hash53(identity(finding)).toString(36).padStart(11, '0');
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
    used.add(key);
    keys.set(finding, key);
  }
  return keys;
}
