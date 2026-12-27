/* The sizes the styles react to, along one line. Marks too near each other go on lines of their
   own. */
import type { Turn } from './sizes.js';

/** The room a mark's words take, as a share of the line. */
const ROOM = 8;
const LINE = 44;

export function Ruler({ turns }: { turns: Turn[] }) {
  if (turns.length === 0) return null;
  const to = Math.max(1600, Math.ceil(((turns.at(-1) as Turn).px * 1.1) / 100) * 100);
  const ends: number[] = [];
  const marks = turns.map((turn) => {
    const at = (turn.px / to) * 100;
    const free = ends.findIndex((end) => at >= end);
    const line = free < 0 ? ends.length : free;
    ends[line] = at + ROOM;
    return { ...turn, at, line };
  });
  return (
    <section className="su-sec">
      <h3>Sizes the styles react to</h3>
      <ul className="su-ruler" style={{ height: ends.length * LINE + 12 }}>
        {marks.map((mark) => (
          <li key={mark.px} style={{ left: `${mark.at}%`, paddingTop: mark.line * LINE + 14 }}>
            <b>{mark.px}px</b>
            <span>{`${mark.rules} ${mark.rules === 1 ? 'rule' : 'rules'}`}</span>
          </li>
        ))}
      </ul>
      <p className="su-ends">
        <span>0px</span>
        <span>{to}px</span>
      </p>
    </section>
  );
}
