import { useEffect, useState, type RefObject } from 'react';

/** Dropping files on an element: a pointer shortcut beside the button that does the same, so it
    needs no keyboard path of its own. Answers whether files are held over the element. */
export function useFileDrop(target: RefObject<HTMLElement | null>, enabled: boolean, take: (files: FileList) => void) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element) return undefined;
    const onOver = (event: DragEvent) => {
      event.preventDefault();
      setOver(enabled);
    };
    const onLeave = () => setOver(false);
    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      if (enabled && event.dataTransfer) take(event.dataTransfer.files);
    };
    element.addEventListener('dragover', onOver);
    element.addEventListener('dragleave', onLeave);
    element.addEventListener('drop', onDrop);
    return () => {
      element.removeEventListener('dragover', onOver);
      element.removeEventListener('dragleave', onLeave);
      element.removeEventListener('drop', onDrop);
    };
  }, [target, enabled, take]);
  return over;
}
