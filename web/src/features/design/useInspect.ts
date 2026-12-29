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
  /** The page itself is what is chosen. */
  page?: boolean;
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
    set(({ chosen }) => ({ chosen: part, page: false, ...(samePart(chosen, part) ? {} : { detail: undefined }) }));
  // Escape clears what is chosen, then goes back to commenting.
  const escape = () => (now.chosen || now.page ? choose(undefined) : leave());
  useReviewKeys({ Escape: on ? escape : undefined });
  return {
    on,
    ...now,
    choose,
    choosePage: () => set(() => ({ chosen: undefined, detail: undefined, page: true })),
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

/** Inspect where only some of the page's elements are parts, as on a component's or a Stylesheet
    page, which hold what is drawn in wrappers of their own. */
export const holding = (inspect: Inspecting, held: (part: PartRef) => boolean): Inspecting => ({
  ...inspect,
  point: (part, press) => inspect.point(part && held(part) ? part : null, press),
  setParts: (parts) => inspect.setParts(parts.filter(held)),
  setDetail: (detail) => inspect.setDetail(detail && { ...detail, path: detail.path.filter(held) }),
});

/** The chosen part, to ask the frame where it is. */
export const chosenAnchors = (inspect: Inspecting | undefined) =>
  inspect?.chosen ? [{ file: inspect.chosen.file, id: inspect.chosen.id }] : [];

/** What the live frame is given while inspecting. */
export const frameLinks = (inspect: Inspecting | undefined) =>
  inspect && {
    detailed: inspect.chosen,
    hovered: inspect.hover && { file: inspect.hover.file, id: inspect.hover.id },
    onPointed: inspect.point,
    onEscape: inspect.escape,
    onParts: inspect.setParts,
    onDetail: inspect.setDetail,
  };
