/* Inspect's state: the part pressed, the one under the pointer, and what the frame says of them.
   Nothing is kept from one screen or state to another. */
import { useState } from 'react';
import { anchorKey } from '../../../frame/protocol.js';
import type { PartDetail, PartRef, Pointed } from '../../../frame/parts-protocol.js';
import { useReviewKeys } from '../review/useReviewKeys.js';

export const samePart = (a: PartRef | null | undefined, b: PartRef | null | undefined) =>
  a === b || Boolean(a && b && anchorKey(a) === anchorKey(b) && a.copy === b.copy);

interface Held {
  place: string;
  chosen?: PartRef | undefined;
  hover?: Pointed | undefined;
  detail?: PartDetail | undefined;
  parts: PartRef[];
}

export function useInspect({ place, on, leave }: { place: string; on: boolean; leave: () => void }) {
  const [held, setHeld] = useState<Held>({ place, parts: [] });
  const now: Held = on && held.place === place ? held : { place, parts: [] };
  const set = (next: (from: Held) => Partial<Held>) =>
    setHeld((was) => {
      const from = was.place === place ? was : { place, parts: [] };
      return { ...from, ...next(from) };
    });
  const choose = (part: PartRef | undefined) =>
    set(({ chosen }) => (samePart(chosen, part) ? { chosen: part } : { chosen: part, detail: undefined }));
  // Escape clears what is chosen, then goes back to commenting.
  const escape = () => (now.chosen ? choose(undefined) : leave());
  useReviewKeys({ Escape: on ? escape : undefined });
  return {
    on,
    ...now,
    choose,
    escape,
    point: (part: Pointed | null, press: boolean) => {
      if (press) choose(part ? { file: part.file, id: part.id, copy: part.copy } : undefined);
      set(() => ({ hover: part ?? undefined }));
    },
    setParts: (parts: PartRef[]) => set(() => ({ parts })),
    setDetail: (detail: PartDetail | null) => set(() => ({ detail: detail ?? undefined })),
  };
}

export type Inspecting = ReturnType<typeof useInspect>;
