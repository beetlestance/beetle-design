/* The design's Break UI on Checks: every screen with content, a few at a time. */
import { BreakRun } from '../../checks/BreakRun.js';
import { startBreak, stopBreak } from '../breaking/store.js';
import type { ReadyWorkspace } from '../workspace.js';
import { runOf, type Row } from './rows.js';

export function DesignRun({ workspace: { design }, rows }: { workspace: ReadyWorkspace; rows: Row[] }) {
  const { going, line, button, progress, said } = runOf(rows);
  const press = () => {
    if (going) stopBreak(design);
    else startBreak(design, ...rows.map((r) => r.screen));
  };
  const failed = rows.filter((r) => r.result.state === 'failed');
  return (
    <BreakRun {...{ line, button, progress, said }} onPress={rows.length > 0 ? press : undefined}>
      {failed.map(({ screen, result }) => (
        <p key={screen.id} className="ck-note">
          {screen.title} was not tried. {result.reason}
        </p>
      ))}
    </BreakRun>
  );
}
