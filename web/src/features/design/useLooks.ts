/* What looks different between the two pages on view: each frame reports how it drew its elements,
   and once both have for the same state, skin and width, they are compared. */
import { useMemo, useState } from 'react';
import type { Measured } from '../../../frame/protocol.js';
import type { ChangeItem } from './changes.js';
import { differences } from './differences.js';

type Side = 'before' | 'after';
/** What a frame drew, and for which combination; no elements when it could not draw. */
interface Drawn {
  combo: string;
  elements: Measured[] | undefined;
}

export function useLooks(combo: string) {
  const [drawn, setDrawn] = useState<Partial<Record<Side, Drawn>>>({});
  const report = (side: Side) => (elements: Measured[] | undefined) =>
    setDrawn((was) => ({ ...was, [side]: { combo, elements } }));
  const { before, after } = drawn;
  const ready = before?.combo === combo && after?.combo === combo;
  const from = ready ? before.elements : undefined;
  const to = ready ? after.elements : undefined;
  const items = useMemo(
    () =>
      from &&
      to &&
      differences(from, to).map(({ anchor, rows, detail }): ChangeItem => {
        return { kind: 'Looks', title: `el:${anchor.id}${rows > 1 ? ` · ${rows} rows` : ''}`, detail, anchor };
      }),
    [from, to],
  );
  return { items, failed: ready && !items, report };
}

export type Looks = ReturnType<typeof useLooks>;
