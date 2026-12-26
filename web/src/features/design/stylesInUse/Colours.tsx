/* The colours in use as text, background and border: a bar of their shares, then one swatch each,
   the tokens first. The colours are the design's own. */
import type { StyleKind } from '../../../../frame/styles-protocol.js';
import type { Value } from './inUse.js';
import { Pick, type Picking } from './Pick.js';
import { COLOUR_USES } from './words.js';

/** Tokens first, each part most used first. */
export const tokensFirst = (values: Value[]) =>
  [...values].sort((a, b) => Number(a.token === '') - Number(b.token === ''));

function Group({ title, values, picking }: { title: string; values: Value[]; picking: Picking }) {
  if (values.length === 0) return null;
  return (
    <div>
      <h4>{title}</h4>
      <div className="su-bar" aria-hidden="true">
        {values.map((v) => (
          <span key={v.key} className="su-seg" style={{ flexGrow: v.count }}>
            <span style={{ background: v.value }} />
          </span>
        ))}
      </div>
      <div className="su-grid">
        {values.map((v) => (
          <Pick key={v.key} {...picking} value={v} className="su-swatch">
            <span className="su-chip" style={{ background: v.value }} />
          </Pick>
        ))}
      </div>
    </div>
  );
}

export function Colours({ of, picking }: { of: (kind: StyleKind) => Value[]; picking: Picking }) {
  return (
    <section className="su-sec">
      <h3>Colours</h3>
      <div className="su-groups">
        {COLOUR_USES.map(({ kind, title }) => (
          <Group key={kind} title={title} values={tokensFirst(of(kind))} picking={picking} />
        ))}
      </div>
    </section>
  );
}
