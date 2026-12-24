/* What the preview's frame tells the page around it. */
export type FromPreviewFrame =
  | { type: 'ready' }
  | { type: 'drawn'; key: number; problem: string | null }
  /** The element a press opened; null when it closed what was open. */
  | { type: 'open'; id: string | null };

const isTextOrNull = (v: unknown) => v === null || typeof v === 'string';

export function parseFromFrame(data: unknown): FromPreviewFrame | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { type, key, problem, id } = data as Record<string, unknown>;
  const known =
    type === 'ready' ||
    (type === 'drawn' && Number.isInteger(key) && isTextOrNull(problem)) ||
    (type === 'open' && isTextOrNull(id));
  return known ? (data as FromPreviewFrame) : undefined;
}
