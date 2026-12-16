import type { ReactNode } from 'react';

/** A status banner at the bottom centre, above the dock; error and warning colours only. A failure
    is an alert; a warning is a polite status. */
export function Banner({ tone, children, action }: { tone: 'fail' | 'warn'; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`banner ${tone}`} role={tone === 'fail' ? 'alert' : 'status'}>
      <span className="banner-dot" aria-hidden="true" />
      <div className="banner-text">{children}</div>
      {action}
    </div>
  );
}
