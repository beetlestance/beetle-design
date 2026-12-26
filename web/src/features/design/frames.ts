/* Where the two frames are (web/frame). The build names them by what they hold (vite.config.ts), so
   the browser keeps them and a new cell asks the server nothing; the dev server has the plain names. */
declare const __FRAMES__: { live: string; check: string } | undefined;

export const FRAMES =
  typeof __FRAMES__ === 'undefined' ? { live: '/frame/index.html', check: '/frame/check.html' } : __FRAMES__;

/** Raised by hand when what a run makes of a page changes outside the check page, whose own changes
    are in the name (docs/system/web.md#kept-results): kept results are found again. A browser's
    update does not raise it. */
export const RUN = 7;
