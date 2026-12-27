/* Styles in use: the colours, type, spacing, radius and shadow the drawn screens use, and the sizes
   their styles react to. Styles: styles/styles-in-use.css. */
import { useMemo } from 'react';
import type { StyleKind } from '../../../../frame/styles-protocol.js';
import { counted } from '../../checks/problems.js';
import type { Design } from '../model.js';
import { Colours } from './Colours.js';
import type { InUse } from './inUse.js';
import type { Picking } from './Pick.js';
import { Ruler } from './Ruler.js';
import { turnsOf } from './sizes.js';
import { Boxes, Type } from './Tiles.js';

function Head({ inUse }: { inUse: InUse }) {
  const { total, read, missed, elements } = inUse;
  const done = read + missed === total;
  return (
    <header className="su-head">
      <h2>Styles in use</h2>
      <div className="su-reading">
        <p className="su-meta" role="status">
          {done
            ? `${counted(read, 'state')} · ${counted(elements, 'element')}`
            : `Reading ${read + missed} of ${counted(total, 'state')} · ${counted(elements, 'element')} so far`}
        </p>
        {!done && <progress className="bk-bar" aria-label="States read" max={total} value={read + missed} />}
      </div>
      {inUse.values.some((v) => v.token === '') && (
        <p className="su-meta">
          <span className="su-nt" aria-hidden="true" />
          not a token
        </p>
      )}
    </header>
  );
}

export function Board(props: { design: Design; inUse: InUse; word: string; picking: Picking }) {
  const { design, inUse, word, picking } = props;
  const turns = useMemo(() => turnsOf(design), [design]);
  const of = (kind: StyleKind) => inUse.values.filter((v) => v.kind === kind);
  return (
    <section className="su" aria-label="Styles in use">
      <Head inUse={inUse} />
      {inUse.missed > 0 && (
        <p className="su-meta" role="alert">
          {counted(inUse.missed, 'state')} did not load or could not be checked, and {inUse.missed === 1 ? 'is' : 'are'}{' '}
          not counted.
        </p>
      )}
      <Colours of={of} picking={picking} />
      <Type of={of} picking={picking} word={word} />
      <Boxes of={of} picking={picking} word={word} />
      <Ruler turns={turns} />
    </section>
  );
}
