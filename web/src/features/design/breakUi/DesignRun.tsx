/* The design's Break UI on Checks: every screen with content, a few at a time, or only the one chosen
   in the list of screens. */
import { BreakRun } from '../../checks/BreakRun.js';
import { startBreak, stopBreak } from '../breaking/store.js';
import type { ReadyWorkspace } from '../workspace.js';
import { NotTried } from './NotTried.js';
import { runOf, type Row } from './rows.js';

interface Props {
  workspace: ReadyWorkspace;
  rows: Row[];
  /** The screen the list is of, or a row that is no screen (Components, Styles). */
  of: string | null;
}

export function DesignRun({ workspace: { design }, rows: every, of }: Props) {
  const rows = of === null ? every : every.filter((r) => r.screen.id === of);
  const { going, line, button, progress, said } = runOf(rows, of !== null);
  // Components and Styles have no content to try.
  if (of !== null && !design.screens.some((s) => s.id === of)) return null;
  const press = () => {
    const screens = rows.map((r) => r.screen);
    if (going) stopBreak(design, ...screens);
    else startBreak(design, ...screens);
  };
  return (
    <BreakRun {...{ line, button, progress, said }} onPress={rows.length > 0 ? press : undefined}>
      <NotTried rows={rows} />
    </BreakRun>
  );
}
