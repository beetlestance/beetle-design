/* A comment's picture of how things were: folded until asked for, and only then read. Used by the
   comments of a design and of screenshots. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Icon } from './Icon.js';

const Opened = createContext<{ ids: ReadonlySet<string>; toggle: (id: string) => void }>({
  ids: new Set(),
  toggle: () => undefined,
});

/** Keeps which cards of a panel show their picture, also while a card is folded away with its group. */
export function KeepPictures({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setIds((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return <Opened.Provider value={{ ids, toggle }}>{children}</Opened.Provider>;
}

/** The comment `id`'s picture; `children` is mounted only while open. */
export function AsItWas({ id, children }: { id: string; children: ReactNode }) {
  const { ids, toggle } = useContext(Opened);
  const open = ids.has(id);
  return (
    <>
      <button type="button" className="cm-fold" aria-expanded={open} onClick={() => toggle(id)}>
        <Icon name={open ? 'down' : 'next'} />
        As it was
      </button>
      {open && children}
    </>
  );
}
