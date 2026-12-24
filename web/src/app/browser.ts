/* The browser this runs in: pages are drawn by it, and another one, or another system's fonts, can lay
   them out differently. Said beside what was measured, and kept with what people say of it. */
import { browserVersion } from '@beetle-design/contracts';

/** "Chrome 142 on macOS". */
export const thisBrowser = browserVersion(navigator.userAgent);
