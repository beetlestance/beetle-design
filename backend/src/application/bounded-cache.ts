/* A least-recently-used map bounded by total weight; the newest entry is always kept. */
export interface BoundedCache<K, V> {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  readonly size: number;
}

export function boundedCache<K, V>(maxWeight: number, weigh: (value: V) => number = () => 1): BoundedCache<K, V> {
  const items = new Map<K, { value: V; weight: number }>();
  let total = 0;
  const drop = (key: K) => {
    const item = items.get(key);
    if (!item) return;
    items.delete(key);
    total -= item.weight;
  };
  return {
    get(key) {
      const item = items.get(key);
      if (!item) return undefined;
      items.delete(key);
      items.set(key, item);
      return item.value;
    },
    set(key, value) {
      drop(key);
      const weight = weigh(value);
      items.set(key, { value, weight });
      total += weight;
      for (const oldest of items.keys()) {
        if (total <= maxWeight || items.size === 1) break;
        drop(oldest);
      }
    },
    get size() {
      return items.size;
    },
  };
}
