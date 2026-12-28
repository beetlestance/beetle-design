/* A panel at the right: it comes and goes for a press that opens or closes it (motion.tsx). One put
   in another's place, as Findings for Comments, is just there. */
import { useRef, type ComponentPropsWithoutRef } from 'react';
import { useComeAndGo } from './motion.js';

export function SidePanel(props: ComponentPropsWithoutRef<'section'>) {
  const ref = useRef<HTMLElement>(null);
  useComeAndGo(ref, 'panel');
  return <section ref={ref} {...props} />;
}
