import { useEffect, useRef, useState } from 'react';

/** A dock key shows an unpinned dock for a moment, so the change it made can be seen. */
export function useDockWake(): [boolean, () => void] {
  const [awake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const wake = () => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), WAKE_MS);
  };
  return [awake, wake];
}

const WAKE_MS = 1500;
