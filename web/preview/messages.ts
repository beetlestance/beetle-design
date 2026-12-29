/* What the preview's frame tells the page around it. */
export type FromPreviewFrame =
  | { type: 'ready' }
  | { type: 'drawn'; key: number; problem: string | null }
  /** A press outside what is open. */
  | { type: 'close' }
  /** A control was pressed. */
  | { type: 'press'; press: string };

const isTextOrNull = (v: unknown) => v === null || typeof v === 'string';

type Said = Record<string, unknown>;

const answers: Record<FromPreviewFrame['type'], (said: Said) => boolean> = {
  ready: () => true,
  drawn: ({ key, problem }) => Number.isInteger(key) && isTextOrNull(problem),
  close: () => true,
  press: ({ press }) => typeof press === 'string',
};

export function parseFromFrame(data: unknown): FromPreviewFrame | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { type } = data as Said;
  if (typeof type !== 'string' || !Object.hasOwn(answers, type)) return undefined;
  return answers[type as FromPreviewFrame['type']](data as Said) ? (data as FromPreviewFrame) : undefined;
}
