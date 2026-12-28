/* The drawings of a message, in the Panes style: the mark's arc and bar in the text's grey, with
   amber as the one accent. */
import type { ReactNode } from 'react';

const ARC = 'M24 46a24 24 0 0 1 48 0Z';
const bar = <rect x="14" y="52" width="68" height="6" rx="3" fill="currentColor" fillOpacity="0.45" />;
const solid = <path d={ARC} fill="currentColor" fillOpacity="0.16" />;
const dashed = (
  <path d={ARC} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 5" />
);

const accent = (d: string, width = 3) => (
  <path
    d={d}
    fill="none"
    stroke="var(--color-brand)"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const DRAWINGS = {
  quiet: [solid, accent('M66 15h9l-9 9h9M80 5h6l-6 6h6', 2.5)],
  empty: [dashed, accent('M48 28v12M42 34h12')],
  noload: [
    <path d="M22 46a24 24 0 0 1 22-24v24ZM52 22a24 24 0 0 1 22 24H52Z" fill="currentColor" fillOpacity="0.16" />,
    accent('M51 12l-6 12h6l-6 12'),
  ],
  nomatch: [solid, accent('M58 24a10 10 0 1 0 20 0a10 10 0 1 0-20 0M75 31l9 9')],
  notfound: [dashed, accent('M43 31a5 5 0 1 1 7 4.6c-1.4.7-2 1.5-2 3M48 43v.2')],
  noaccess: [
    solid,
    accent('M42 33v-4a6 6 0 0 1 12 0v4'),
    <rect x="39" y="33" width="18" height="11" rx="2.5" fill="var(--color-brand)" />,
  ],
} satisfies Record<string, ReactNode[]>;

export type Drawing = keyof typeof DRAWINGS;

export function Art({ name }: { name: Drawing }) {
  return (
    <svg className="msg-art" viewBox="0 0 96 64" width="96" height="64" aria-hidden="true">
      {DRAWINGS[name].map((shape, i) => (
        <g key={i}>{shape}</g>
      ))}
      {bar}
    </svg>
  );
}
