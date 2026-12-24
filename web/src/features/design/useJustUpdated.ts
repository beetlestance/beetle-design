import { useEffect, useRef, useState } from 'react';

const NEW_MS = 6000;

/** True for a few seconds after the head moves while the page is open. */
export function useJustUpdated(head: string | undefined): boolean {
  const seen = useRef(head);
  const [updated, setUpdated] = useState(false);
  useEffect(() => {
    const before = seen.current;
    seen.current = head;
    if (before === undefined || head === undefined || before === head) return undefined;
    setUpdated(true);
    const timer = setTimeout(() => setUpdated(false), NEW_MS);
    return () => clearTimeout(timer);
  }, [head]);
  return updated;
}
