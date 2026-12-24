/* Words to say to an agent, ready to copy. Where the browser does not allow copying they are
   selected instead. */
import { useRef, useState } from 'react';
import { copyText } from '../../app/files.js';

export function CopyLine({ words }: { words: string }) {
  const code = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState<boolean>();
  const copy = async () => {
    const done = await copyText(words);
    setCopied(done);
    if (!done && code.current) window.getSelection()?.selectAllChildren(code.current);
  };
  return (
    <>
      <div className="dr-ask-line">
        <code ref={code}>{words}</code>
        <button type="button" className="btn ghost" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="sr-only" role="status">
        {copied ? 'Copied' : ''}
      </p>
      {copied === false && <p className="quiet">The browser did not allow copying; the words are selected.</p>}
    </>
  );
}
