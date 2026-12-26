/* One value on Styles in use: its picture, its name and how many elements have it. Pressing it says
   where. */
import type { ReactNode } from 'react';
import type { Value } from './inUse.js';
import { nameOf, uses } from './words.js';

export interface Picking {
  /** The chosen value's key. */
  chosen: string | undefined;
  onPick: (key: string) => void;
  /** Not every state is read: the counts are not the last word. */
  reading: boolean;
}

const countOf = (value: Value, reading: boolean) =>
  reading ? `${value.count.toLocaleString()} so far` : uses(value.count);

/** The dashed circle, and what it says to who does not see it. */
export function NotToken({ token }: { token: string | null }) {
  if (token !== '') return null;
  return (
    <>
      <span className="su-nt" aria-hidden="true" />
      <span className="sr-only">not a token: </span>
    </>
  );
}

export function Pick(props: Picking & { value: Value; className: string; children: ReactNode }) {
  const { value, className, children, chosen, onPick, reading } = props;
  const name = nameOf(value);
  return (
    <button
      type="button"
      className={`su-pick ${className}`}
      data-value={value.key}
      aria-pressed={chosen === value.key}
      onClick={() => onPick(value.key)}
    >
      {children}
      <span className="su-cap">
        <NotToken token={value.token} />
        <span className="su-name">{name}</span>
        <span className="su-dot" aria-hidden="true">
          ·
        </span>
        <span className="su-n">{countOf(value, reading)}</span>
      </span>
    </button>
  );
}
