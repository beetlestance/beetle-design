/* In Inspect, for a part a component draws: the component, and the screens that use it, each with
   how often. */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { usedSaid } from './componentRows.js';
import { toComponent } from './componentSection.js';
import { type ComponentUses } from './componentUses.js';
import { useComponentIndex } from './useComponentIndex.js';
import { titleOf, type Design } from './model.js';
import { carried, screenPath, useQueryChange } from './view.js';

interface Props {
  design: Design;
  component: string;
  /** The screen on view; none where a component or a page is. */
  screen?: string | undefined;
  profile: string;
  /** The component is what is on the stage. */
  shown?: boolean;
  /** Count only the uses of this `kind`, as for one icon. */
  kind?: string | undefined;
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

/** The screens that use the component, or, with `kind`, that use it as that `kind`. */
function screensOf({ screens, kinds }: ComponentUses, kind: string | undefined) {
  if (kind === undefined) return screens;
  const on = new Map<string, number>();
  for (const found of kinds.filter((k) => k.variant.split(', ').includes(`kind=${kind}`)))
    for (const [screen, times] of found.on) on.set(screen, (on.get(screen) ?? 0) + times);
  return [...on].map(([screen, times]) => ({ screen, times }));
}

/** The component's name, a press opening it; on the stage already, it is only named. */
function Named({ component, shown }: { component: string; shown: boolean }) {
  const [, change] = useQueryChange();
  const name = (
    <>
      <Icon name="component" />
      <span>{titleOf(component)}</span>
    </>
  );
  if (shown) return <p className="ins-line">{name}</p>;
  return (
    <button type="button" className="ins-line" onClick={() => change(toComponent(component))}>
      {name}
      <span className="sr-only"> component, open it</span>
      <Icon name="next" />
    </button>
  );
}

export function UsedBy({ design, component, screen, profile, shown = false, kind }: Props) {
  const [open, setOpen] = useState(false);
  const uses = useComponentIndex(design, profile)?.get(component);
  const on = uses && screensOf(uses, kind);
  const said = on && usedSaid(on.length);
  return (
    <div className="ins-group ins-used">
      <Named component={component} shown={shown} />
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
