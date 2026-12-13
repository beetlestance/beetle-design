import type { ReactNode } from 'react';

/** A status banner that floats above the bottom edge; error and warning colours only. */
export function Banner({ tone, children, action }: { tone: 'fail' | 'warn'; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`banner ${tone}`} role="alert">
      <span className="banner-dot" aria-hidden="true" />
      <span>{children}</span>
      {action}
    </div>
  );
}
