/* The screens a run of Break UI failed on: one line for each reason, which opens on their names. */
import { useState } from 'react';
import { FoldHead } from '../../checks/LineFold.js';
import type { Row } from './rows.js';

function Same({ rows, reason }: { rows: Row[]; reason: string }) {
  const [open, setOpen] = useState(false);
  if (rows.length === 1) return <p className="ck-note">{`${rows[0]?.screen.title} was not tried. ${reason}`}</p>;
  return (
    <div className="ck-untried">
      <FoldHead
        label={`${rows.length} screens were not tried. ${reason}`}
        open={open}
        onToggle={() => setOpen(!open)}
      />
      {open && (
        <ul>
          {rows.map(({ screen }) => (
            <li key={screen.id}>{screen.title}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NotTried({ rows }: { rows: Row[] }) {
  const failed = rows.filter((r) => r.result.state === 'failed');
  const reasons = [...new Set(failed.map((r) => r.result.reason ?? ''))];
  return reasons.map((reason) => (
    <Same key={reason} rows={failed.filter((r) => (r.result.reason ?? '') === reason)} reason={reason} />
  ));
}
