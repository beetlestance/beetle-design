/* What was pressed in a view that waits to be replaced (components/Held.tsx), so that its own
   switches answer at once. */
import { createContext } from 'react';
import type { Side } from './context.js';

/** `design:project` or `review:project`, else another page. */
export const SidePressed = createContext<string | undefined>(undefined);
export const ViewPressed = createContext<string | undefined>(undefined);

export const sideOf = (page: string | undefined): Side | undefined =>
  page === undefined ? undefined : page.startsWith('design:') ? 'design' : 'implementation';
