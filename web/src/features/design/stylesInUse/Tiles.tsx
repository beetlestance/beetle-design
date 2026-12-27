/* Type, spacing, radius and shadow in use, each value drawn as itself. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import type { StyleKind } from '../../../../frame/styles-protocol.js';
import { tokensFirst } from './Colours.js';
import type { Value } from './inUse.js';
import { Pick, type Picking } from './Pick.js';

interface Props {
  of: (kind: StyleKind) => Value[];
  picking: Picking;
  /** What the type is shown with: the design's name. */
  word: string;
}

/** Larger than this, a specimen says nothing more. */
const LARGEST = 40;

const px = (v: Value) => parseFloat(v.value) || 0;

interface RowProps {
  values: Value[];
  picking: Picking;
  className: string;
  art: (v: Value) => ReactNode;
  /** Words on one baseline. */
  base?: boolean;
}

function Row({ values, picking, className, art, base }: RowProps) {
  return (
    <div className={base ? 'su-row is-base' : 'su-row'}>
      {values.map((v) => (
        <Pick key={v.key} {...picking} value={v} className={className}>
          {art(v)}
        </Pick>
      ))}
    </div>
  );
}

const specimen = (style: CSSProperties, text: string) => (
  <span className="su-specimen" style={style} aria-hidden="true">
    {text}
  </span>
);

const lines = (v: Value) => (
  <span className="su-lines" style={{ rowGap: Math.max(2, (px(v) || 18) - 6) }} aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="su-sub">
      <h4>{title}</h4>
      {children}
    </div>
  );
}

export function Type({ of, picking, word }: Props) {
  const sizes = tokensFirst(of('size').sort((a, b) => px(b) - px(a)));
  const weights = tokensFirst(of('weight').sort((a, b) => px(a) - px(b)));
  return (
    <section className="su-sec">
      <h3>Type</h3>
      <Row
        values={sizes}
        picking={picking}
        className="su-text"
        base
        art={(v) => specimen({ fontSize: Math.min(px(v), LARGEST) }, word)}
      />
      <div className="su-pair">
        <Sub title="Families">
          <Row
            values={tokensFirst(of('family'))}
            picking={picking}
            className="su-text"
            base
            art={(v) => specimen({ fontFamily: v.value, fontSize: 32 }, 'Ag')}
          />
        </Sub>
        <Sub title="Weights">
          <Row
            values={weights}
            picking={picking}
            className="su-text"
            base
            art={(v) => specimen({ fontWeight: px(v), fontSize: 24 }, word)}
          />
        </Sub>
        <Sub title="Line height">
          <Row
            values={tokensFirst(of('line').sort((a, b) => px(b) - px(a)))}
            picking={picking}
            className="su-tile"
            art={lines}
          />
        </Sub>
      </div>
    </section>
  );
}

/** Spacing values shown before "Show all". */
const FEW = 8;

function Spacing({ of, picking }: Props) {
  const [all, setAll] = useState(false);
  const values = of('space');
  const most = values.length > FEW && !all ? values.slice(0, FEW) : values;
  // A chosen one is shown even while the others are folded.
  const chosen = values.find((v) => v.key === picking.chosen && !most.includes(v));
  const shown = tokensFirst([...most, ...(chosen ? [chosen] : [])].sort((a, b) => px(a) - px(b)));
  return (
    <section className="su-sec">
      <h3>Spacing</h3>
      <Row
        values={shown}
        picking={picking}
        className="su-gap"
        art={(v) => <span className="su-space" style={{ width: Math.min(px(v), 56) }} aria-hidden="true" />}
      />
      {values.length > FEW && (
        <button type="button" className="btn plain" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${values.length}`}
        </button>
      )}
    </section>
  );
}

export function Boxes(props: Props) {
  const { of, picking } = props;
  const bySize = tokensFirst(of('radius').sort((a, b) => px(a) - px(b)));
  return (
    <div className="su-pair">
      <Spacing {...props} />
      <section className="su-sec">
        <h3>Radius</h3>
        <Row
          values={bySize}
          picking={picking}
          className="su-tile"
          art={(v) => <span className="su-radius" style={{ borderRadius: v.value }} aria-hidden="true" />}
        />
      </section>
      <section className="su-sec">
        <h3>Shadow</h3>
        <Row
          values={tokensFirst(of('shadow'))}
          picking={picking}
          className="su-tile"
          art={(v) => (
            <span className="su-hold" aria-hidden="true">
              <span style={{ boxShadow: v.value }} />
            </span>
          )}
        />
      </section>
    </div>
  );
}
