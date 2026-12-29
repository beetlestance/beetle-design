/* The Findings panel's list for a whole screen: what is said of the screen as it is built, then how much
   the checks found on each state, which opens that state's own. */
import { Message } from '../../components/Message.js';
import { Item } from './DesignChecks.js';
import { titleOf } from './model.js';
import type { Reviewing } from './useReviewing.js';
import type { ScreenFound } from './useScreenFindings.js';

const named = (states: ScreenFound['states']) => states.map((s) => titleOf(s.id)).join(', ');

interface Props {
  found: ScreenFound;
  reviewing: Reviewing;
  onState: (id: string) => void;
}

function Built({ found, reviewing }: Pick<Props, 'found' | 'reviewing'>) {
  if (found.structure.length === 0) return null;
  return (
    <section className="dz-findgroup">
      <h3>
        Structure <span>{found.structure.length}</span>
      </h3>
      <ul>
        {found.structure.map((f) => (
          <Item key={f.key} finding={f} reviewing={reviewing} />
        ))}
      </ul>
    </section>
  );
}

export function ScreenFindings({ found, reviewing, onState }: Props) {
  const some = found.states.filter((s) => s.count > 0);
  const clean = found.states.filter((s) => s.checked && s.count === 0);
  const unchecked = found.states.filter((s) => !s.checked);
  const lines = [
    clean.length > 0 && `Nothing found: ${named(clean)}`,
    unchecked.length > 0 && `Not checked at this size yet: ${named(unchecked)}`,
  ].filter((line) => line !== false);
  if (some.length === 0 && found.structure.length === 0)
    return (
      <Message small>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Message>
    );
  return (
    <>
      <Built found={found} reviewing={reviewing} />
      {some.length > 0 && (
        <section className="dz-findgroup">
          <h3>
            Checks <span>{found.count - found.structure.length}</span>
          </h3>
          <ul>
            {some.map((s) => (
              <li key={s.id} className="dz-find">
                <button type="button" className="dz-onstate" onClick={() => onState(s.id)}>
                  <span className="dz-findmsg">{titleOf(s.id)}</span>
                  <span className="dz-findat">{s.count} found</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lines.map((line) => (
        <p key={line} className="dz-clean">
          {line}
        </p>
      ))}
    </>
  );
}
