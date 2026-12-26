/* Which part something is on, in words. The id shows on hover, and a press copies it. */
import { useState } from 'react';
import { copyText } from '../app/files.js';
import { plainTip } from './HoverLabel.js';

export function PartName({ said, id }: { said: string; id: string }) {
  const [copied, setCopied] = useState(false);
  const full = `el:${id}`;
  return (
    <p className="part-on">
      <button
        type="button"
        {...plainTip(copied ? `Copied ${full}` : `${full} · Copy gives this id`)}
        onClick={() => void copyText(full).then(setCopied)}
        onBlur={() => setCopied(false)}
      >
        {said}
      </button>
      <span className="sr-only" role="status">
        {copied ? `Copied ${full}` : ''}
      </span>
    </p>
  );
}
