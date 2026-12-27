declare const __FRAMES__: { live: string } | undefined;
export const FRAMES = typeof __FRAMES__ === 'undefined' ? { live: '/frame/index.html' } : __FRAMES__;
/** Raise when the renderer's analysis changes. Both sides must use the same generation. */
export const RUN = 10;
