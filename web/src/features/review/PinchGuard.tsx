/* The workbench's guard against the browser's zoom, around every view that draws a design or a
   screenshot, waiting and message states included (app/App.tsx), so that no screen can forget it.
   It is the one owner of the pinch listeners; a screen says with `usePinch` what a pinch over its
   boards zooms. Pages outside it keep the browser's zoom. */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { useTooSmall } from '../../components/TooSmall.js';
import { catchPinch, PinchContext, type Guard } from './usePinch.js';

export function PinchGuard({ children }: { children: ReactNode }) {
  const [guard] = useState<Guard>(() => ({ zooms: undefined, released: 0 }));
  // A window too small for the app shows a plain page instead, which zooms as any does.
  const small = useTooSmall();
  useLayoutEffect(() => (small ? undefined : catchPinch(document, guard)), [guard, small]);
  return <PinchContext value={guard}>{children}</PinchContext>;
}
