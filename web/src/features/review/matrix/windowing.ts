/** Windowing math for the matrix: which rows and columns are on screen, and where to scroll so
    one is. Sizes are fixed per item, so positions are prefix sums and lookups binary searches. */

/** Start positions of each item plus the total: `offsets[i]` to `offsets[i + 1]` is item `i`. */
export function offsetsOf(sizes: readonly number[]): number[] {
  const offsets = [0];
  let at = 0;
  for (const size of sizes) {
    at += size;
    offsets.push(at);
  }
  return offsets;
}

/** The item that contains position `y` (the last item for positions past the end). */
export function indexAt(offsets: readonly number[], y: number): number {
  const count = offsets.length - 1;
  if (count <= 0) return 0;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((offsets[mid] ?? 0) <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface Range {
  /** First item shown. */
  first: number;
  /** One past the last item shown. */
  end: number;
}

/** Items that overlap `[start, start + extent)`, with `overscan` more on each side. */
export function rangeOf(offsets: readonly number[], start: number, extent: number, overscan: number): Range {
  const count = offsets.length - 1;
  if (count <= 0 || extent <= 0) return { first: 0, end: 0 };
  const first = indexAt(offsets, Math.max(0, start));
  const last = indexAt(offsets, Math.max(0, start + extent - 1));
  return { first: Math.max(0, first - overscan), end: Math.min(count, last + 1 + overscan) };
}

/** The items to render: the range, plus `keep` (the focused item) so focus never leaves the DOM. */
export function indicesOf(range: Range, keep: number | undefined): number[] {
  const list: number[] = [];
  if (keep !== undefined && keep < range.first) list.push(keep);
  for (let i = range.first; i < range.end; i++) list.push(i);
  if (keep !== undefined && keep >= range.end) list.push(keep);
  return list;
}

/** The scroll position that shows item `index` whole, moving as little as possible. */
export function scrollToShow(offsets: readonly number[], index: number, scroll: number, extent: number): number {
  const top = offsets[index] ?? 0;
  const bottom = offsets[index + 1] ?? top;
  if (top < scroll) return top;
  if (bottom > scroll + extent) return Math.max(0, Math.min(top, bottom - extent));
  return scroll;
}
