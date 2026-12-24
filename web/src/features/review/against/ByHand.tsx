/* What an Admin paired by hand, said where it shows: the control in the implementation's caption,
   and why a state has no screenshot when its own was paired elsewhere. */
import { tip } from '../../../components/HoverLabel.js';
import type { Design } from '../../design/model.js';
import type { PairChange } from '../../sides/data.js';
import { statesOf, type PairKind, type Pairing } from '../../sides/pairing.js';
import type { Case, Shot } from '../model.js';

const back = (kind: PairKind, implementation: string): PairChange => ({ kind, implementation, design: undefined });

/** What on view was paired by hand: its names, and the changes that pair it automatically again. */
export function byHand(pairing: Pairing, item: Case, shot: Shot | undefined) {
  return [
    ...(pairing.howOf(item.id) === 'corrected' ? [{ what: 'state', change: back('case', item.id) }] : []),
    ...(shot && pairing.skins.corrected(shot.skin) ? [{ what: 'skin', change: back('skin', shot.skin) }] : []),
    ...(shot && pairing.viewports.corrected(shot.viewport)
      ? [{ what: 'viewport', change: back('viewport', shot.viewport) }]
      : []),
  ];
}

/** "state", or "state, skin and viewport". */
function listOf(what: string[]): string {
  const last = what[what.length - 1] ?? '';
  return what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${last}` : last;
}

/** "Paired by hand", or which parts were. */
function wordsFor(what: string[]): string {
  if (what.join() === 'state') return 'Paired by hand';
  const named = listOf(what);
  return `${named.charAt(0).toUpperCase()}${named.slice(1)} paired by hand`;
}

/** The dialog's line. */
export const sentenceFor = (what: string[]) =>
  `The ${listOf(what)} ${what.length > 1 ? 'were' : 'was'} paired by hand.`;

/** In the implementation's caption: an Admin's way to the dialog, which anyone else only reads of
    when something was paired by hand. */
export function PairControl(props: {
  pairing: Pairing;
  item: Case;
  shot: Shot | undefined;
  admin: boolean;
  onAsk: (opener: HTMLElement) => void;
}) {
  const { pairing, item, shot, admin, onAsk } = props;
  const what = byHand(pairing, item, shot).map((h) => h.what);
  const words = what.length ? wordsFor(what) : undefined;
  if (!admin) return words ? <span className="sd-fix">{words}</span> : null;
  return (
    <button
      type="button"
      className={words ? 'sd-fix' : 'sd-fix is-auto'}
      aria-haspopup="dialog"
      {...tip(words ? 'Change or reset the pairing' : 'Wrong screenshot for this design?')}
      onClick={(event) => onAsk(event.currentTarget)}
    >
      {words ?? 'Wrong screenshot?'}
    </button>
  );
}

interface Resets {
  /** Only an Admin may reset. */
  admin: boolean;
  busy: boolean;
  onReset: (changes: PairChange[]) => void;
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
          <button
            type="button"
            className="dz-pick sd-reset"
            aria-disabled={busy}
            aria-label={`Reset the pairing of “${item.title}” to automatic`}
            onClick={() => !busy && onReset([back('case', item.id)])}
          >
            Reset
          </button>
        )}
      </div>
    );
  });
}
