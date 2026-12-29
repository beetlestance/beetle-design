/* What looks different between the two pages on view: each frame reports how it drew its elements,
   and once both have for the same state, skin and width, they are compared. */
import { useMemo, useState } from 'react';
import type { Anchor, Measured } from '../../../frame/protocol.js';
import type { ChangeItem } from './changes.js';
import { differences } from './differences.js';

type Side = 'before' | 'after';
/** What a frame drew, and for which combination; no elements when it could not draw. */
interface Drawn {
  combo: string;
  elements: Measured[] | undefined;
}

/** What a line calls the element: `gone` when only the earlier version has it. */
export type Namer = (anchor: Anchor, gone: boolean) => string;

const unnamed: Namer = () => '';

/** `named` is left out where the lines are only counted. */
export function useLooks(combo: string, named: Namer = unnamed) {
  const [drawn, setDrawn] = useState<Partial<Record<Side, Drawn>>>({});
  const report = (side: Side) => (elements: Measured[] | undefined, of: string) =>
    setDrawn((was) => ({ ...was, [side]: { combo: of, elements } }));
  const { before, after } = drawn;
  const ready = before?.combo === combo && after?.combo === combo;
  const from = ready ? before.elements : undefined;
  const to = ready ? after.elements : undefined;
  const items = useMemo(
    () =>
      from &&
      to &&
      differences(from, to).map(({ anchor, rows, detail, gone }): ChangeItem => {
        const title = `${named(anchor, gone)}${rows > 1 ? ` · ${rows} rows` : ''}`;
        return { kind: 'Looks', title, detail, anchor };
      }),
    [from, to, named],
  );
  return { items, failed: ready && !items, report, combo };
}

export type Looks = ReturnType<typeof useLooks>;
