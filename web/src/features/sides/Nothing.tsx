/* An empty frame beside the design, where Compare with design has no screenshot to show. */
import type { ReactNode } from 'react';

export function Nothing(props: { title: string; text: string; children?: ReactNode }) {
  const { title, text, children } = props;
  return (
    <div className="sd-nothing">
      <div className="sd-frame">
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}
