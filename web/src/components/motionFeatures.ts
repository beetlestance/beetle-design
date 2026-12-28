/* What Motion's small components can do, loaded after the page (components/motion.tsx). The mark
   that slides and the board that glides need layout animations, which only `domMax` has. */
import { domMax } from 'motion/react';

export const features = domMax;
