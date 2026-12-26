/* What the preview's frame tells the page around it. */
export type FromPreviewFrame =
  | { type: 'ready' }
  | { type: 'drawn'; key: number; problem: string | null }
  /** The element a press opened; null when it closed what was open. */
  | { type: 'open'; id: string | null }
  /** A link was pressed: a screen, screen.state or `back`. */
  | { type: 'go'; to: string; move: string | null };

const isTextOrNull = (v: unknown) => v === null || typeof v === 'string';

type Said = Record<string, unknown>;

const answers: Record<FromPreviewFrame['type'], (said: Said) => boolean> = {
  ready: () => true,
  drawn: ({ key, problem }) => Number.isInteger(key) && isTextOrNull(problem),
  open: ({ id }) => isTextOrNull(id),
  go: ({ to, move }) => typeof to === 'string' && isTextOrNull(move),
};

export function parseFromFrame(data: unknown): FromPreviewFrame | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { type } = data as Said;
  if (typeof type !== 'string' || !Object.hasOwn(answers, type)) return undefined;
  return answers[type as FromPreviewFrame['type']](data as Said) ? (data as FromPreviewFrame) : undefined;
}
