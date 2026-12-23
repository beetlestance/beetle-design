/* One row of a settings list (`.hp-list.settings`): its label, what it is, and its action. */
import { useId, type ReactNode } from 'react';

export function SetRow({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  const id = useId();
  return (
    <section className="set-row" aria-labelledby={id}>
      <h2 id={id} className="set-label">
        {label}
      </h2>
      <div className="set-body">{children}</div>
      <div className="set-act">{action}</div>
    </section>
  );
}
