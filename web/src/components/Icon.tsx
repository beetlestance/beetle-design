import type { ReactNode } from 'react';

/** Line icons on a 24 px grid, drawn with the stroke colour: the approved prototype's set
    (docs/design/reference). Every control that shows one has its own accessible name. */
const PATHS = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  file: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M11 9h1M11 12h1M11 15h1" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.4M12 17h.01" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  tablet: (
    <>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  desktop: (
    <>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  wide: (
    <>
      <rect x="1" y="6" width="22" height="11" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  board: (
    <>
      <rect x="2" y="5" width="9" height="14" rx="1.5" />
      <rect x="13" y="5" width="9" height="14" rx="1.5" />
    </>
  ),
  beside: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 4v16M6 9h3M6 13h3M15 9h3M15 13h3" />
    </>
  ),
  alone: <rect x="5" y="4" width="14" height="16" rx="2" />,
  swipe: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 2v20" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
    </>
  ),
  diff: (
    <>
      <rect x="3" y="3" width="12" height="12" rx="1.5" />
      <rect x="9" y="9" width="12" height="12" rx="1.5" />
    </>
  ),
  history: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5" />
      <path d="M3.5 4v4.5H8M12 7.5V12l3 2" />
    </>
  ),
  play: <path d="M8 5l11 7-11 7z" />,
  commentMode: <path d="M4 5h16v11H9l-5 4zM12 7.5v6M9 10.5h6" />,
  inspect: <path d="M4 4h4M11 4h4M4 4v4M4 11v4M11 11l9 3.5-4 1.5-1.5 4z" />,
  down: <path d="M6 9l6 6 6-6" />,
  back: <path d="M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-4" />,
  restart: <path d="M6 5v14M19 5l-9 7 9 7z" />,
  replay: <path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.7L3 8M3 3v5h5" />,
  fullScreen: <path d="M3 5h18v14H3zM13 9h4v4M11 15H7v-4" />,
  leaveFullScreen: <path d="M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5" />,
  skins: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
    </>
  ),
  fit: <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />,
  width: <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />,
  focus: <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />,
  comment: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  sidebar: <path d="M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zM9 4v16" />,
  checks: (
    <>
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
    </>
  ),
  export: <path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />,
  link: (
    <>
      <path d="M10 13.5a4.5 4.5 0 0 0 6.8.5l2.9-2.9a4.5 4.5 0 0 0-6.4-6.4L11.6 6.4" />
      <path d="M14 10.5a4.5 4.5 0 0 0-6.8-.5l-2.9 2.9a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  prev: <path d="M15 18l-6-6 6-6" />,
  next: <path d="M9 18l6-6-6-6" />,
  edit: <path d="M4 20l4-1 11-11-3-3L5 16zM14 7l3 3" />,
  reply: <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v4" />,
  trash: <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12" />,
  filter: <path d="M3 5h18l-7 8v6l-4-2v-4z" />,
  component: (
    <path d="M12 3l3.5 3.5L12 10 8.5 6.5zM6.5 8.5L10 12l-3.5 3.5L3 12zM17.5 8.5L21 12l-3.5 3.5L14 12zM12 14l3.5 3.5L12 21l-3.5-3.5z" />
  ),
  lines: <path d="M2 5h20M2 12h20M2 19h20" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </>
  ),
  approve: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </>
  ),
  'side-design': (
    <>
      <path d="M12 3l6 9-6 9-6-9zM12 3v7" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  'side-impl': <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" />,
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/** A viewport's icon from its width in CSS pixels. */
export function viewportIcon(width: number): IconName {
  if (width <= 500) return 'phone';
  if (width <= 1100) return 'tablet';
  if (width <= 1920) return 'desktop';
  return 'wide';
}
