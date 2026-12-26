/* In Inspect, for a part a component draws: the component, and the screens that use it, each with
   how often. */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { usedSaid } from './componentRows.js';
import { toComponent } from './componentSection.js';
import { useComponentIndex } from './componentUses.js';
import { titleOf, type Design } from './model.js';
import { carried, screenPath, useQueryChange } from './view.js';

interface Props {
  design: Design;
  component: string;
  /** The screen on view. */
  screen: string;
  profile: string;
}

const timesSaid = (n: number) => (n === 1 ? 'once' : `${n} times`);

/** The screens that use something, each with how often; a press opens one in Inspect. */
export function ScreenLinks({ on, here }: { on: { screen: string; times: number }[]; here?: string | undefined }) {
  const [params] = useQueryChange();
  const { project = '' } = useParams();
  const inspect = carried(params, { inspect: '1' });
  return (
    <ul>
      {on.map((s) => (
        <li key={s.screen}>
          <Link className="ins-line" to={screenPath(project, s.screen) + inspect}>
            <span>{titleOf(s.screen)}</span>
            <span className="ins-raw">
              {timesSaid(s.times)}
              {s.screen === here ? ', here' : ''}
            </span>
            <Icon name="next" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function UsedBy({ design, component, screen, profile }: Props) {
  const [, change] = useQueryChange();
  const [open, setOpen] = useState(false);
  const on = useComponentIndex(design, profile)?.get(component)?.screens;
  const said = on && usedSaid(on.length);
  return (
    <div className="ins-group ins-used">
      <button type="button" className="ins-line" onClick={() => change(toComponent(component))}>
        <Icon name="component" />
        <span>{titleOf(component)}</span>
        <span className="sr-only"> component, open it</span>
        <Icon name="next" />
      </button>
      {on && on.length > 0 && (
        <button type="button" className="ins-line" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>Used on {said}</span>
          <Icon name="down" />
        </button>
      )}
      {open && on && <ScreenLinks on={on} here={screen} />}
    </div>
  );
}
