/* Below 768 px the app has one thing to say: it is drawn for a tablet or a computer. Sign-in and
   consent are not behind this. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { copyText } from '../app/files.js';
import { Message } from './Message.js';

const SMALL = '(max-width: 767.98px)';

const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia(SMALL) : undefined);

function subscribe(changed: () => void) {
  const media = query();
  media?.addEventListener('change', changed);
  return () => media?.removeEventListener('change', changed);
}

export const useTooSmall = () => useSyncExternalStore(subscribe, () => query()?.matches === true);

export function TooSmall() {
  const [copied, setCopied] = useState<boolean>();
  // The page stays as it was behind this, so none of its keys may act on what is not seen.
  useEffect(() => {
    const hold = (event: KeyboardEvent) => {
      // A dialog in a body portal can still be visible after resizing.
      if (event.target instanceof Element && event.target.closest('[role="dialog"]')) return;
      event.stopPropagation();
    };
    window.addEventListener('keydown', hold, true);
    return () => window.removeEventListener('keydown', hold, true);
  }, []);
  return (
    <main className="too-small">
      <Message
        art="quiet"
        level={1}
        title="Open this on a tablet or computer"
        actions={
          <button type="button" className="btn" onClick={() => void copyText(window.location.href).then(setCopied)}>
            Copy link
          </button>
        }
      >
        <p role="status" className={copied === undefined ? 'sr-only' : undefined}>
          {copied === false ? window.location.href : copied ? 'Link copied.' : ''}
        </p>
      </Message>
    </main>
  );
}
