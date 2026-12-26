/* A least-recently-used map bounded by total weight; the newest entry is always kept. Where the
   weight is an estimate of the bytes held, the maximum is the cache's share of the heap
   (docs/system/services.md#memory). */
export interface BoundedCache<K, V> {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  readonly size: number;
}

export function boundedCache<K, V>(
  maxWeight: number,
  weigh: (value: V, key: K) => number = () => 1,
): BoundedCache<K, V> {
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
      const weight = weigh(value, key);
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

/** About what an entry holds besides its value: the map's slot, the wrapper and the key. */
export const entryBytes = (key: string) => 150 + key.length;

export const megabytes = (n: number) => n * 1024 * 1024;

/* What is computed once for a key: kept, and shared by everyone who asks while it is being made. */
export function sharedCache<V>(maxWeight: number, weigh?: (value: V, key: string) => number) {
  const kept = boundedCache<string, { value: V }>(maxWeight, weigh && (({ value }, key) => weigh(value, key)));
  const underWay = new Map<string, Promise<V>>();
  const get = (key: string, make: () => Promise<V>): Promise<V> => {
    const found = kept.get(key);
    if (found) return Promise.resolve(found.value);
    const known =
      underWay.get(key) ??
      make()
        .then((value) => {
          kept.set(key, { value });
          return value;
        })
        .finally(() => underWay.delete(key));
    underWay.set(key, known);
    return known;
  };
  /** Keeps a value that was made on the way to something else. */
  const set = (key: string, value: V) => kept.set(key, { value });
  return Object.assign(get, { set });
}
