/* Bound the wait for complete results while amortising frame resizes. The
   check plan lists all sizes and skins of a combination consecutively. */
import type { CheckJob } from './checkStore.js';

const BATCH_SIZE = 16;

export function* batches<T>(items: readonly T[], key: (item: T) => string) {
  let start = 0;
  const seen = new Set<string>();
  for (const [index, item] of items.entries()) {
    const id = key(item);
    if (seen.size === BATCH_SIZE && !seen.has(id)) {
      yield items.slice(start, index);
      start = index;
      seen.clear();
    }
    seen.add(id);
  }
  if (start < items.length) yield items.slice(start);
}

/** Change execution order only. Findings and the saved result names still
    use the original plan. Keep both lanes on the same size when possible. */
export function checkLanes(jobs: CheckJob[], count: number) {
  const lanes = Array.from({ length: Math.min(count, jobs.length) }, () => [] as CheckJob[]);
  let next = 0;
  for (const batch of batches(jobs, (job) => job.combo)) {
    const sizes = new Map<string, CheckJob[]>();
    for (const job of batch) {
      const { width, height } = job.viewport;
      const key = width + 'x' + height;
      const group = sizes.get(key) ?? [];
      group.push(job);
      sizes.set(key, group);
    }
    for (const group of sizes.values()) {
      for (const job of group) {
        lanes[next]?.push(job);
        next = (next + 1) % lanes.length;
      }
    }
  }
  return lanes;
}
