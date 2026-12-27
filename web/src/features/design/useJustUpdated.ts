import { useEffect, useRef, useState } from 'react';

const NEW_MS = 6000;

/** True for a few seconds after the version on screen moves while the page is open: not when the
    address asks for another one. */
export function useJustUpdated(asked: string | null, shown: string | undefined): boolean {
  const seen = useRef({ asked, shown });
  const [updated, setUpdated] = useState(false);
  useEffect(() => {
    const before = seen.current;
    seen.current = { asked, shown };
    if (before.asked !== asked || before.shown === undefined || shown === undefined || before.shown === shown)
      return undefined;
    setUpdated(true);
    const timer = setTimeout(() => setUpdated(false), NEW_MS);
    return () => clearTimeout(timer);
  }, [asked, shown]);
  return updated;
}
