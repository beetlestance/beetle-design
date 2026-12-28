/* The Findings panel's list for a whole screen: how much the checks found on each state, which opens
   that state's own. */
import { Message } from '../../components/Message.js';
import { titleOf } from './model.js';
import type { ScreenFound } from './useScreenFindings.js';

const named = (states: ScreenFound['states']) => states.map((s) => titleOf(s.id)).join(', ');

export function ScreenFindings({ found, onState }: { found: ScreenFound; onState: (id: string) => void }) {
  const some = found.states.filter((s) => s.count > 0);
  const clean = found.states.filter((s) => s.checked && s.count === 0);
  const unchecked = found.states.filter((s) => !s.checked);
  const lines = [
    clean.length > 0 && `Nothing found: ${named(clean)}`,
    unchecked.length > 0 && `Not checked at this size yet: ${named(unchecked)}`,
  ].filter((line) => line !== false);
  if (some.length === 0)
    return (
      <Message small>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Message>
    );
  return (
    <>
      <section className="dz-findgroup">
        <h3>
          Checks <span>{found.count}</span>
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
      {lines.map((line) => (
        <p key={line} className="dz-clean">
          {line}
        </p>
      ))}
    </>
  );
}
