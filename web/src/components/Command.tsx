import { useState } from 'react';

/** A shell command with a copy button. The button says when the copy worked or failed. */
export function Command({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState('copied'),
      () => setState('failed'),
    );
  return (
    <div className="cmd">
      <code>{text}</code>
      <button type="button" className="btn ghost" onClick={() => void copy()} aria-label={`Copy: ${text}`}>
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}
      </button>
    </div>
  );
}
