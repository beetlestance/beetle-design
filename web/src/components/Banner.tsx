import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { StatusDot, type Tone } from './StatusDot.js';

interface BannerProps {
  tone: Tone;
  children: ReactNode;
  action?: ReactNode;
  className?: string | undefined;
}

/** A status banner at the bottom centre, above the dock. A failure is an alert; a warning or
    information is a polite status. */
export function Banner(props: BannerProps) {
  const { tone, children, action, className } = props;
  // At the end of the body, so that it stands by the window and not by the screen's own box.
  return createPortal(
    <div className={['banner', tone, className].filter(Boolean).join(' ')} role={tone === 'fail' ? 'alert' : 'status'}>
      <div className="banner-text">
        <StatusDot tone={tone} />
        {children}
      </div>
      {action}
    </div>,
    document.body,
  );
}
