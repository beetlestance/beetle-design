import type { ReactNode } from 'react';

export type Tone = 'fail' | 'warn' | 'info' | 'mute';

/** A pill with a small status dot and its word. */
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="ls-chip">
      <span className={`ls-dot is-${tone}`} aria-hidden="true" />
      {children}
    </span>
  );
}
