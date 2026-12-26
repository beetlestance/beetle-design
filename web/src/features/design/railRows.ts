/* What the sections of a design's Review panel share. */
import type { Choice, Since, TreeScreen, TreeState } from '../../components/screenRows.js';

/** What the one search and filter are. */
export interface Found {
  choice: Choice;
  query: string;
  since: Since | undefined;
}

/** A section's rows as the filter reads them: one group of states. */
export const asGroup = (id: string, rows: TreeState[]): TreeScreen[] => [
  { id, title: id, open: true, states: rows, onPick: () => undefined },
];
