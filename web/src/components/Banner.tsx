import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface BannerProps {
  tone: 'fail' | 'warn';
  children: ReactNode;
  action?: ReactNode;
  className?: string | undefined;
}

/** A status banner at the bottom centre, above the dock; error and warning colours only. A failure
    is an alert; a warning is a polite status. */
export function Banner(props: BannerProps) {
  const { tone, children, action, className } = props;
  // At the end of the body, so that it stands by the window and not by the screen's own box.
  return createPortal(
    <div className={['banner', tone, className].filter(Boolean).join(' ')} role={tone === 'fail' ? 'alert' : 'status'}>
      <span className="banner-dot" aria-hidden="true" />
      <div className="banner-text">{children}</div>
      {action}
    </div>,
    document.body,
  );
}
