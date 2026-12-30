/* componentUses.ts's index for the page, worked out after it has drawn. */
import { useEffect, useState } from 'react';
import { componentIndex, knownIndex, type ComponentIndex } from './componentUses.js';
import type { Design } from './model.js';

/** Undefined until it is worked out, and while not asked for. */
export function useComponentIndex(design: Design, profile: string, asked = true): ComponentIndex | undefined {
  const [, setMade] = useState(0);
  const known = knownIndex(design, profile);
  useEffect(() => {
    if (!asked || known) return undefined;
    const soon = setTimeout(() => {
      componentIndex(design, profile);
      setMade((n) => n + 1);
    });
    return () => clearTimeout(soon);
  }, [design, profile, asked, known]);
  return asked ? known : undefined;
}
