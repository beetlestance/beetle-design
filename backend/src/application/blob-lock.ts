import { keyedLock } from './keyed-lock.js';

/** One task per blob hash at a time: publishing a blob's bytes and deleting an unused blob never
    interleave, so a removal cannot delete a file another upload has just stored. */
export const blobLock = keyedLock();
