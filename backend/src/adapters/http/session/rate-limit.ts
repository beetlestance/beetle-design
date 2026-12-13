/** A fixed-window counter per client address, so one client cannot lock out another. */
export function rateLimit(limit: number, windowMs: number, now: () => number) {
  const windows = new Map<string, { start: number; count: number }>();
  return (client: string): boolean => {
    const at = now();
    // Bounded: old windows are dropped whenever the map grows.
    if (windows.size > 10_000) for (const [key, w] of windows) if (at - w.start >= windowMs) windows.delete(key);
    const current = windows.get(client);
    if (!current || at - current.start >= windowMs) {
      windows.set(client, { start: at, count: 1 });
      return true;
    }
    current.count++;
    return current.count <= limit;
  };
}
