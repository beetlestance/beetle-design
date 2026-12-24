/* What an Admin paired by hand, said where it shows: a note above the captions, and why a state
   has no screenshot when its own was paired elsewhere. Reset returns to automatic pairing. */
import type { Design } from '../../design/model.js';
import type { PairChange } from '../../sides/data.js';
import { statesOf, type PairKind, type Pairing } from '../../sides/pairing.js';
import type { Case, Shot } from '../model.js';

const back = (kind: PairKind, implementation: string): PairChange => ({ kind, implementation, design: undefined });

/** What on view was paired by hand: its names, and the changes that pair it automatically again. */
function byHand(pairing: Pairing, item: Case, shot: Shot | undefined) {
  return [
    ...(pairing.howOf(item.id) === 'corrected' ? [{ what: 'state', change: back('case', item.id) }] : []),
    ...(shot && pairing.skins.corrected(shot.skin) ? [{ what: 'skin', change: back('skin', shot.skin) }] : []),
    ...(shot && pairing.viewports.corrected(shot.viewport)
      ? [{ what: 'viewport', change: back('viewport', shot.viewport) }]
      : []),
  ];
}

/** "Paired by hand", or which parts were. */
function wordsFor(what: string[]): string {
  if (what.join() === 'state') return 'Paired by hand';
  const last = what[what.length - 1] ?? '';
  const named = what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${last}` : last;
  return `${named.charAt(0).toUpperCase()}${named.slice(1)} paired by hand`;
}

interface Resets {
  /** Only an Admin may reset. */
  admin: boolean;
  busy: boolean;
  onReset: (changes: PairChange[]) => void;
}

function Reset({ all, busy, label, onPress }: { all: boolean; busy: boolean; label: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className="dz-pick sd-reset"
      aria-disabled={busy}
      aria-label={label}
      onClick={() => !busy && onPress()}
    >
      {all ? 'Reset all' : 'Reset'}
    </button>
  );
}

export function HandNote(props: Resets & { pairing: Pairing; item: Case; shot: Shot | undefined }) {
  const { pairing, item, shot, admin, busy, onReset } = props;
  const hand = byHand(pairing, item, shot);
  if (hand.length === 0) return null;
  const all = hand.length > 1;
  return (
    <p className="sd-hand">
      {wordsFor(hand.map((h) => h.what))}
      {admin && (
        <Reset
          all={all}
          busy={busy}
          label={all ? 'Reset all to automatic pairing' : 'Reset to automatic pairing'}
          onPress={() => onReset(hand.map((h) => h.change))}
        />
      )}
    </p>
  );
}

/** Under "Not implemented yet": the screenshot that would be here, and where it was paired. */
export function HeldElsewhere(props: Resets & { design: Design; pairing: Pairing; refOn: string }) {
  const { design, pairing, refOn, admin, busy, onReset } = props;
  const states = statesOf(design);
  return pairing.heldFrom(refOn).map((item) => {
    const to = states.find((s) => s.id === pairing.refOf(item.id))?.label;
    return (
      <div key={item.id} className="sd-held">
        <p>
          The screenshot “{item.title}” was {to ? `paired by hand with ${to}` : 'marked by hand as not in the design'}.
        </p>
        {admin && (
          <Reset
            all={false}
            busy={busy}
            label={`Reset the pairing of “${item.title}” to automatic`}
            onPress={() => onReset([back('case', item.id)])}
          />
        )}
      </div>
    );
  });
}
