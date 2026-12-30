/* Whether Export comments is open, on either side. */
import { useRef, useState } from 'react';

export function useExportDialog() {
  const [exportOpen, setExport] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  return {
    exportOpen,
    openExport: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setExport(true);
    },
    /** Closing gives focus back to the element that opened Export comments, while it is still on the page. */
    exportDialog: {
      onClose: () => setExport(false),
      returnFocus: () => (opener.current?.isConnected ? opener.current : null),
    },
  };
}
