/* One line to copy: a command or an address, with a copy icon at its end. */
import { useState, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';

const said = { idle: '', copied: 'Copied.', failed: 'Not copied: select the text and copy it.' };

/** `what` names it for the button: "Copy the MCP address". `of` says what it is for, or picks it. */
export function CopyBox({ text, what, of }: { text: string; what: string; of?: ReactNode }) {
  const [last, setLast] = useState<{ text: string; state: keyof typeof said }>();
  // What was said of another command says nothing of this one.
  const state = last?.text === text ? last.state : 'idle';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLast({ text, state: 'copied' });
    } catch {
      setLast({ text, state: 'failed' });
    }
  };
  return (
    <div className="copy-box">
      <div>
        {of && <span className="copy-of">{of}</span>}
        <code>{text}</code>
      </div>
      <button
        type="button"
        className="icon-btn copy-btn"
        aria-label={`Copy ${what}`}
        {...tip(state === 'copied' ? 'Copied' : 'Copy')}
        onClick={() => void copy()}
      >
        <Icon name={state === 'copied' ? 'approve' : 'copy'} />
      </button>
      <span className={state === 'failed' ? 'copy-failed' : 'sr-only'} role="status">
        {said[state]}
      </span>
    </div>
  );
}
