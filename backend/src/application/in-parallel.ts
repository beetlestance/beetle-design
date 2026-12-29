/* Blob storage may be a bucket, where every call is a request: a path someone waits on makes its
   calls several at a time. */
const atOnce = 16;

/** `task` for every item, a few at a time; the results in the items' order. After a failure no
    further item starts, and the first error is thrown once the ones under way have ended. */
export async function inParallel<T, R>(
  items: readonly T[],
  task: (item: T) => Promise<R>,
  most = atOnce,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const pending = items.entries();
  let failed: { error: unknown } | undefined;
  const worker = async () => {
    for (const [index, item] of pending) {
      if (failed) return;
      try {
        results[index] = await task(item);
      } catch (error) {
        failed ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(most, items.length) }, worker));
  if (failed) throw failed.error;
  return results;
}
