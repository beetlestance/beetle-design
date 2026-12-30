import { useState } from 'react';
import type { DesignResponse } from '@beetle-design/contracts';
import { useDelayed } from '../../components/useDelayed.js';
import type { Version } from './versions.js';

/** A version read sooner than this takes the place of the one before without a word. */
const AT_ONCE_MS = 150;

interface Shown {
  design: { data: DesignResponse | undefined };
  files: { isPlaceholderData: boolean };
  asked: string | null;
  id: string | undefined;
}

/** The version someone chose while its files are on their way. One that is only followed, as the
    draft is while it is saved, is not said: the one before stays until it has arrived. */
export function useOpening({ design, files, asked, id }: Shown): Version | undefined {
  const waits = files.isPlaceholderData;
  const [arrived, setArrived] = useState(asked);
  if (!waits && arrived !== asked) setArrived(asked);
  const chosen = waits && arrived !== asked;
  const said = useDelayed(chosen, AT_ONCE_MS);
  return chosen && said ? design.data?.versions.find((v) => v.id === id) : undefined;
}
