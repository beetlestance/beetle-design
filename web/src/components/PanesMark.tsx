/** The Panes mark: an amber dome split into four panes, over a bar in the ink colour. */
export function PanesMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="mark" viewBox="0 0 22 22" width={size} height={size} fill="none" aria-hidden="true">
      <path d="M3 14a8 8 0 0 1 16 0Z" fill="var(--color-brand)" />
      <path d="M11 6.2V14M3.6 10.4h14.8" stroke="var(--color-brand-ink)" strokeWidth="1.4" />
      <rect x="2" y="15.2" width="18" height="2.2" rx="1.1" fill="currentColor" />
    </svg>
  );
}
