/* An Admin's corrections from Compare: saved one after another, with why one was refused. */
import { useState } from 'react';
import { useProjectRole } from '../../../app/account.js';
import { usePairChange, type PairChange } from '../../sides/data.js';

export function useCorrections(project: string) {
  const admin = useProjectRole() === 'admin';
  const pair = usePairChange(project);
  /** What opened the dialog, which gets the focus back; null while it is closed. */
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [done, setDone] = useState('');
  /** True once every change is saved; `version` is the design's on view. */
  const save = async (changes: PairChange[], version: string) => {
    setDone('');
    try {
      for (const change of changes) await pair.mutateAsync({ ...change, version });
    } catch {
      // Shown from `problem`.
      return false;
    }
    setDone(changes.every((c) => c.design === undefined) ? 'Back to automatic pairing' : 'Pairing saved');
    return true;
  };
  return {
    admin,
    save,
    done,
    busy: pair.isPending,
    problem: pair.error?.message,
    opener,
    /** Opens the dialog; without `from`, the focused button opened it (a menu item hands it back). */
    ask: (from = document.activeElement as HTMLElement | null) => {
      pair.reset();
      setOpener(from);
    },
    close: () => setOpener(null),
  };
}
