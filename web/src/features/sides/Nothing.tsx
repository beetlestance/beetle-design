/* An empty frame in place of a page or screenshot that one side does not have. */
import type { ReactNode } from 'react';

export function Nothing(props: { caption?: string; title: string; text: string; children?: ReactNode }) {
  const { caption, title, text, children } = props;
  return (
    <div className="sd-nothing">
      {caption !== undefined && <p className="sd-nothing-cap">{caption}</p>}
      <div className="sd-frame">
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}
