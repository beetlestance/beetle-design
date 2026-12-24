/* Where the two frames are (web/frame). The build names them by what they hold (vite.config.ts), so
   the browser keeps them and a new cell asks the server nothing; the dev server has the plain names. */
declare const __FRAMES__: { live: string; check: string } | undefined;

export const FRAMES =
  typeof __FRAMES__ === 'undefined' ? { live: '/frame/index.html', check: '/frame/check.html' } : __FRAMES__;
