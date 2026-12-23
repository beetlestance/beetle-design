/* Which state of the design a case is compared with. Its id says so; an Admin may choose another,
   or none, and that is kept for later uploads. Skins and viewports are listed when their ids
   found no pair, or an Admin chose one. */
import { Fragment } from 'react';
import { useProjectRole } from '../../../app/account.js';
import { stateName, type Design } from '../../design/model.js';
import type { PairChange } from '../../sides/data.js';
import type { Axis, PairKind, Pairing } from '../../sides/pairing.js';
import type { Case, ReviewModel, Shot } from '../model.js';
import { labelOf } from '../selection.js';
import { PopPick } from './PopPick.js';

interface PairProps {
  design: Design;
  pairing: Pairing;
  model: ReviewModel;
  item: Case;
  shot: Shot;
  onPair: (change: PairChange) => void;
}

const statesOf = (design: Design) =>
  design.screens.flatMap((s) =>
    s.states.map((state) => ({ id: `${s.id}/${state.id}`, label: `${s.title} · ${stateName(state.id)}` })),
  );

/** One kind's choices: the design's, "Not in the design", and back to pairing by id. */
function Choices(props: {
  kind: PairKind;
  implementation: string;
  options: readonly { id: string; label: string }[];
  current: string | undefined;
  corrected: boolean;
  onPair: (change: PairChange) => void;
}) {
  const { kind, implementation, options, current, corrected, onPair } = props;
  const pair = (design: string | null | undefined) => () => onPair({ kind, implementation, design });
  return (
    <>
      {options.map((o) => (
        <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === current} onClick={pair(o.id)}>
          {o.label}
          {o.id === current && !corrected && <span className="sd-absent">same id</span>}
        </button>
      ))}
      <span className="more-sep" role="separator" />
      <button type="button" role="menuitemradio" aria-checked={current === undefined} onClick={pair(null)}>
        Not in the design
      </button>
      {corrected && (
        <button type="button" role="menuitem" onClick={pair(undefined)}>
          Pair by id again
        </button>
      )}
    </>
  );
}

function AxisChoices(props: PairProps & { kind: 'skin' | 'viewport'; axis: Axis }) {
  const { kind, axis, design, model, shot, onPair } = props;
  const id = shot[kind];
  const current = axis.toDesign(id);
  if (current !== undefined && !axis.corrected(id)) return null;
  const [options, mine] = kind === 'skin' ? [design.file.skins, model.skins] : [design.file.viewports, model.viewports];
  return (
    <Fragment>
      <p className="dz-menu-head sd-menu-next" aria-hidden="true">
        Design {kind} for {labelOf(mine, id)}
      </p>
      <Choices
        kind={kind}
        implementation={id}
        options={options}
        current={current}
        corrected={axis.corrected(id)}
        onPair={onPair}
      />
    </Fragment>
  );
}

export function PairPick(props: PairProps) {
  const { design, pairing, item, onPair } = props;
  const admin = useProjectRole() === 'admin';
  const states = statesOf(design);
  const ref = pairing.refOf(item.id);
  const label = ref === undefined ? 'Not in the design' : (states.find((s) => s.id === ref)?.label ?? ref);
  if (!admin) return <span className="sd-pair is-fixed">{label}</span>;
  const own = pairing.unitOf(item.id)?.name ?? item.title;
  return (
    <PopPick
      className="sd-pair"
      plain
      name={`Design state: ${label}`}
      menu={`Design state for ${own}`}
      width={300}
      label={<span>{label}</span>}
    >
      {(close) => {
        const pair = (change: PairChange) => {
          close();
          onPair(change);
        };
        return (
          <>
            <Choices
              kind="case"
              implementation={item.id}
              options={states}
              current={ref}
              corrected={pairing.howOf(item.id) === 'corrected'}
              onPair={pair}
            />
            <AxisChoices {...props} kind="skin" axis={pairing.skins} onPair={pair} />
            <AxisChoices {...props} kind="viewport" axis={pairing.viewports} onPair={pair} />
            <p className="sd-menu-note">Kept for later uploads. Admins can change it.</p>
          </>
        );
      }}
    </PopPick>
  );
}
