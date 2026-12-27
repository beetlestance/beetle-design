/* After an approval the view goes to the next in the panel's list that still waits for one. The list
   says which that is, and whatever approves goes there once the approval is saved. They stand
   apart on the page, so it is kept here: a page has one list. */
import { useEffect } from 'react';

type Go = () => void;

let next: Go | undefined;

/** Said by the panel's list, with the panel away too. */
export function useNextToApprove(go: Go | undefined) {
  useEffect(() => {
    next = go;
    return () => {
      next = undefined;
    };
  }, [go]);
}

/** Taken as Approve is pressed, called once it is saved. It does nothing when no other waits, or
    when the reviewer has gone elsewhere meanwhile. */
export function goingOn(): Go {
  const go = next;
  const from = window.location.href;
  return () => {
    if (window.location.href === from) go?.();
  };
}
