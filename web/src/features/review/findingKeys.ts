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

type Box = NonNullable<Finding['box']>;
/** A box on the grid: x, y, width and height in grid steps. */
type Cell = [x: number, y: number, width: number, height: number];

const cellOf = (box: Box): Cell => [snap(box.x), snap(box.y), snap(box.width), snap(box.height)];

const keyText = (f: Finding, where: string) => [f.rule, f.shot, where].join('\u0000');

const hashKey = (text: string) => hash53(text).toString(36).padStart(11, '0');

/** What makes a finding the same finding in a later revision: its rule, its shot, and the element
    it names (`selector`); without a selector, its box on the grid. */
function identity(f: Finding): string {
  if (f.selector) return keyText(f, `selector:${f.selector}`);
  return keyText(f, `box:${f.box ? cellOf(f.box).join(',') : ''}`);
}

/** A stable key for every finding, its id in links (`finding=`). Eleven base-36 characters, so it
    never reads as an old manifest index. Findings alike in rule, shot and place are told apart
    by their order: the second gets `-2`, the third `-3`. */
export function findingKeys(findings: Finding[]): Map<Finding, string> {
  const keys = new Map<Finding, string>();
  const used = new Set<string>();
  for (const finding of findings) {
    const base = hashKey(identity(finding));
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
    used.add(key);
    keys.set(finding, key);
  }
  return keys;
}

/** How far a box is from a grid cell, edge by edge (left, top, right, bottom), in pixels; undefined
    when any edge is more than one grid step away. */
function edgeDistance(box: Box, [x, y, width, height]: Cell): number | undefined {
  const edges = [
    box.x - x * GRID,
    box.y - y * GRID,
    box.x + box.width - (x + width) * GRID,
    box.y + box.height - (y + height) * GRID,
  ].map(Math.abs);
  return edges.every((d) => d <= GRID) ? edges.reduce((a, b) => a + b, 0) : undefined;
}

/** The cells a box key could name for this finding with every edge within one grid step: one
    step either way for x and y, two for width and height (both edges may move). */
function* nearCells([x, y, width, height]: Cell): Generator<Cell> {
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dw = -2; dw <= 2; dw++) for (let dh = -2; dh <= 2; dh++) yield [x + dx, y + dy, width + dw, height + dh];
}

/** How far a box finding is from the box a key names, if the key names a box of the same rule and
    shot within one grid step on every edge. */
function distanceToKey(f: Finding, base: string): number | undefined {
  if (f.selector || !f.box) return undefined;
  for (const cell of nearCells(cellOf(f.box))) {
    if (hashKey(keyText(f, `box:${cell.join(',')}`)) === base) return edgeDistance(f.box, cell);
  }
  return undefined;
}

/** Finds the finding a link's key names. An exact key wins. A box key with no exact match (the box
    moved across a grid line) takes the finding of the same rule and shot whose box is nearest the
    key's, within 16 px on every edge; the first in manifest order on a tie. Selector keys stay exact. */
export function findingFinder(findings: Finding[], keys = findingKeys(findings)) {
  const byKey = new Map([...keys].map(([f, k]) => [k, f]));
  return (key: string): Finding | undefined => {
    const exact = byKey.get(key);
    if (exact) return exact;
    const base = key.replace(/-\d+$/, '');
    let nearest: Finding | undefined;
    let best = Infinity;
    for (const f of findings) {
      const d = distanceToKey(f, base);
      if (d !== undefined && d < best) [nearest, best] = [f, d];
    }
    return nearest;
  };
}
