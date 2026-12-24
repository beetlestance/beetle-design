/* "Wrong screenshot for this design?": an Admin says which design state the screenshot on view
   shows, and which of the design's skins and viewports when its own found none. Nothing is saved
   until Save or Reset (back to automatic pairing); what is saved is kept for later uploads. */
import { useRef, useState, type RefObject } from 'react';
import { AccessSheet } from '../../../components/AccessSheet.js';
import type { Design } from '../../design/model.js';
import type { PairChange } from '../../sides/data.js';
import { statesOf, type Axis, type PairKind, type Pairing } from '../../sides/pairing.js';
import type { Case, ReviewModel, Shot } from '../model.js';
import { labelOf } from '../selection.js';
import { byHand, sentenceFor } from './ByHand.js';

/** "Not in the design", as a select's value. */
const NONE = '';

interface Field {
  kind: PairKind;
  implementation: string;
  label: string;
  options: readonly { id: string; label: string }[];
  now: string;
}

/** A skin or viewport is asked about only when its own name found none, or it was chosen by hand. */
function axisField(kind: 'skin' | 'viewport', axis: Axis, id: string, { design, model }: Asked): Field[] {
  const now = axis.toDesign(id);
  if (now !== undefined && !axis.corrected(id)) return [];
  const [options, mine] = kind === 'skin' ? [design.file.skins, model.skins] : [design.file.viewports, model.viewports];
  return [{ kind, implementation: id, label: `Design ${kind} for ${labelOf(mine, id)}`, options, now: now ?? NONE }];
}

interface Asked {
  design: Design;
  pairing: Pairing;
  model: ReviewModel;
  item: Case;
  /** Undefined when nothing was captured in the skin and viewport on view. */
  shot: Shot | undefined;
}

function fieldsOf(asked: Asked): Field[] {
  const { design, pairing, item, shot } = asked;
  const state: Field = {
    kind: 'case',
    implementation: item.id,
    label: 'Design state this screenshot shows',
    options: statesOf(design),
    now: pairing.refOf(item.id) ?? NONE,
  };
  if (!shot) return [state];
  return [
    state,
    ...axisField('skin', pairing.skins, shot.skin, asked),
    ...axisField('viewport', pairing.viewports, shot.viewport, asked),
  ];
}

function Choice(props: {
  field: Field;
  value: string;
  onChange: (value: string) => void;
  first: RefObject<HTMLSelectElement | null> | undefined;
}) {
  const { field, value, onChange, first } = props;
  return (
    <label className="ac-select sd-choice">
      {field.label}
      <select ref={first} value={value} onChange={(event) => onChange(event.target.value)}>
        {field.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
        <option value={NONE}>Not in the design</option>
      </select>
    </label>
  );
}

export function PairDialog(
  props: Asked & {
    busy: boolean;
    problem: string | undefined;
    onSave: (changes: PairChange[]) => void;
    onClose: () => void;
    returnFocus: () => HTMLElement | null;
  },
) {
  const { item, busy, problem, onSave, onClose, returnFocus } = props;
  const fields = fieldsOf(props);
  const [chosen, setChosen] = useState<Partial<Record<PairKind, string>>>({});
  const first = useRef<HTMLSelectElement>(null);
  const hand = byHand(props.pairing, item, props.shot);
  const changes = fields.flatMap(({ kind, implementation, now }): PairChange[] => {
    const value = chosen[kind] ?? now;
    return value === now ? [] : [{ kind, implementation, design: value === NONE ? null : value }];
  });
  return (
    <AccessSheet
      title="Wrong screenshot for this design?"
      confirm={busy ? 'Saving…' : 'Save'}
      busy={busy}
      incomplete={changes.length === 0}
      problem={problem ? `The change was not saved. ${problem}` : ''}
      initialFocus={first}
      returnFocus={returnFocus}
      onSubmit={() => onSave(changes)}
      onClose={onClose}
      aside={
        hand.length > 0 && (
          <button
            type="button"
            className="btn ghost sd-aside"
            aria-disabled={busy}
            aria-label={hand.length > 1 ? 'Reset all to automatic pairing' : 'Reset to automatic pairing'}
            onClick={() => !busy && onSave(hand.map((h) => h.change))}
          >
            {hand.length > 1 ? 'Reset all' : 'Reset'}
          </button>
        )
      }
    >
      <p>
        The screenshot “{item.title}” ({item.id}) is compared with the design state below. If it shows something else,
        choose what it shows.
      </p>
      {hand.length > 0 && <p>{sentenceFor(hand.map((h) => h.what))}</p>}
      {fields.map((field, i) => (
        <Choice
          key={field.kind}
          field={field}
          value={chosen[field.kind] ?? field.now}
          onChange={(value) => setChosen({ ...chosen, [field.kind]: value })}
          first={i === 0 ? first : undefined}
        />
      ))}
      <p className="sd-choice-note">Saved for this project, and kept for later uploads.</p>
    </AccessSheet>
  );
}
