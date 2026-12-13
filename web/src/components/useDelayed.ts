import { useEffect, useState } from 'react';

/** True once `active` has stayed true for `ms`; loading lines never flash for fast answers. */
export function useDelayed(active: boolean, ms = 400): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return undefined;
    }
    const timer = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return shown;
}
