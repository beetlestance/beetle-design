/* The design's state in Compare with design, as a menu that goes to another one, on both sides. A
   case's id says which state it pairs with; an Admin may correct that from the menu's end, and it
   is kept for later uploads. */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useProjectRole } from '../../../app/account.js';
import { Icon } from '../../../components/Icon.js';
import { stateName, type Design } from '../../design/model.js';
import type { PairChange } from '../../sides/data.js';
import type { Axis, PairKind, Pairing, Unit } from '../../sides/pairing.js';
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
  onOpen: (unit: Unit) => void;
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

/** What on view an Admin paired, each with the change that pairs it by id again. */
function correctionsOn({ pairing, item, shot }: PairProps) {
  const undo = (label: string, kind: PairKind, implementation: string) => ({
    label,
    change: { kind, implementation, design: undefined },
  });
  return [
    ...(pairing.howOf(item.id) === 'corrected' ? [undo('Pair by id again', 'case', item.id)] : []),
    ...(pairing.skins.corrected(shot.skin) ? [undo('Pair this skin by id again', 'skin', shot.skin)] : []),
    ...(pairing.viewports.corrected(shot.viewport)
      ? [undo('Pair this viewport by id again', 'viewport', shot.viewport)]
      : []),
  ];
}

/** The design's states, to go to; an Admin's corrections after them. */
function States(props: PairProps & { admin: boolean; onChange: () => void }) {
  const { pairing, item, onOpen, onPair, admin, onChange } = props;
  const units = pairing.groups.flatMap((g) => g.units).filter((u) => u.ref !== undefined);
  return (
    <>
      {units.map((unit) => (
        <button
          key={unit.key}
          type="button"
          role="menuitemradio"
          aria-checked={unit.item?.id === item.id}
          onClick={() => onOpen(unit)}
        >
          {unit.name}
          {!unit.item && <span className="sd-absent">not implemented</span>}
        </button>
      ))}
      {admin && (
        <div className="sd-menu-end" role="none">
          <span className="more-sep" role="separator" />
          {correctionsOn(props).map(({ label, change }) => (
            <button key={change.kind} type="button" role="menuitem" onClick={() => onPair(change)}>
              {label}
            </button>
          ))}
          <button type="button" role="menuitem" data-change="" onClick={onChange}>
            Change what this screenshot is paired with…
          </button>
        </div>
      )}
    </>
  );
}

/** An Admin's choice of what the screenshot on view is paired with. */
function Correct(props: PairProps & { onBack: () => void }) {
  const { design, pairing, item, onPair, onBack } = props;
  return (
    <>
      <button type="button" role="menuitem" className="sd-back" onClick={onBack}>
        <Icon name="prev" />
        Back to states
      </button>
      <Choices
        kind="case"
        implementation={item.id}
        options={statesOf(design)}
        current={pairing.refOf(item.id)}
        corrected={pairing.howOf(item.id) === 'corrected'}
        onPair={onPair}
      />
      <AxisChoices {...props} kind="skin" axis={pairing.skins} />
      <AxisChoices {...props} kind="viewport" axis={pairing.viewports} />
      <p className="sd-menu-note">Kept for later uploads. Admins can change it.</p>
    </>
  );
}

type Level = 'states' | 'pair';

/** The menu's level; changing it takes the focus along, as the item that had it is gone. */
function Levels({ level, children }: { level: Level; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(level);
  useEffect(() => {
    if (was.current === level) return;
    was.current = level;
    // From the top, so the new level's heading is seen.
    box.current?.parentElement?.scrollTo({ top: 0 });
    const first = level === 'pair' ? '[aria-checked="true"]' : '[data-change]';
    (box.current?.querySelector<HTMLElement>(first) ?? box.current?.querySelector('button'))?.focus();
  }, [level]);
  return (
    <div ref={box} className="sd-level" role="none">
      {children}
    </div>
  );
}

export function PairPick(props: PairProps) {
  const { design, pairing, item, onPair, onOpen } = props;
  const admin = useProjectRole() === 'admin';
  const [level, setLevel] = useState<Level>('states');
  const ref = pairing.refOf(item.id);
  const label = ref === undefined ? 'Not in the design' : (statesOf(design).find((s) => s.id === ref)?.label ?? ref);
  return (
    <PopPick
      className="sd-pair"
      plain
      name={`Design state: ${label}`}
      menu={level === 'states' ? 'Go to a state' : `What the screenshot “${item.title}” is paired with`}
      width={320}
      label={<span>{label}</span>}
      onOpen={() => setLevel('states')}
    >
      {(close) => {
        const then =
          <T,>(act: (value: T) => void) =>
          (value: T) => {
            close();
            act(value);
          };
        const shared = { ...props, onPair: then(onPair), onOpen: then(onOpen) };
        return (
          <Levels level={level}>
            {level === 'states' ? (
              <States {...shared} admin={admin} onChange={() => setLevel('pair')} />
            ) : (
              <Correct {...shared} onBack={() => setLevel('states')} />
            )}
          </Levels>
        );
      }}
    </PopPick>
  );
}
