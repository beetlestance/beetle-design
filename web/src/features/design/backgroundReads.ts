/** Limit heavy background reads. Aborted waiters leave the queue immediately, while
    opening a version explicitly always bypasses it. */
function limitReads(limit: number) {
  let active = 0;
  const waiting = new Set<() => void>();
  function enter(signal: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      signal.throwIfAborted();
      const cancel = () => {
        waiting.delete(start);
        reject(signal.reason);
      };
      const start = () => {
        waiting.delete(start);
        signal.removeEventListener('abort', cancel);
        active += 1;
        resolve();
      };
      if (active < limit) start();
      else {
        waiting.add(start);
        signal.addEventListener('abort', cancel, { once: true });
      }
    });
  }
  return async <T>(signal: AbortSignal, read: () => Promise<T>) => {
    await enter(signal);
    try {
      signal.throwIfAborted();
      return await read();
    } finally {
      active -= 1;
      waiting.values().next().value?.();
    }
  };
}
export const historyRead = limitReads(2);
export const previewRead = limitReads(2);
