/* Checks' middle panel: Break UI's run at its top, the severities that filter, then each distinct
   problem once. */
import type { ReactNode } from 'react';
import { counted, SEVERITIES, SEVERITY_NAMES, type Problem, type ScreenRef, type Severity } from './problems.js';

export function Badge({ severity }: { severity: Severity }) {
  return (
    <span className={`ck-badge is-${severity}`}>
      <span className={`ck-sev is-${severity}`} aria-hidden="true" />
      {SEVERITY_NAMES[severity]}
    </span>
  );
}

interface ListProps {
  /** The problems of the screens on view, and those the chosen severity leaves of them. */
  here: Problem[];
  list: Problem[];
  states: number;
  components?: number | undefined;
  pages?: number | undefined;
  /** The one screen on view. */
  screen: ScreenRef | undefined;
  /** Said in place of "No problems" where not everything was looked at. */
  unread?: ((screen: ScreenRef | undefined) => string | undefined) | undefined;
  pending?: boolean | undefined;
  /** More are still being found. */
  soFar?: boolean | undefined;
  shown: Severity | undefined;
  chosen: string | undefined;
  onShow: (severity: Severity | undefined) => void;
  onPick: (key: string) => void;
  run: ReactNode;
  notes?: ReactNode;
  foot?: ReactNode;
}

/** A design without screens has no states: what was looked at is its components' pages. */
const lookedAt = ({ states, pages }: ListProps) =>
  states === 0 && pages ? counted(pages, 'component') : counted(states, 'state');

/** "No problems", "9 problems", and while more are being found "9 problems so far". */
function foundOf({ here, soFar }: ListProps): string {
  if (here.length === 0) return 'No problems';
  return `${counted(here.length, 'problem')}${soFar ? ' so far' : ''}`;
}

function headingOf(props: ListProps): string {
  const { here, components, screen } = props;
  const looked = lookedAt(props);
  if (here.length === 0) {
    if (props.pending) return `Checking ${screen?.title ?? looked}`;
    const unread = props.unread?.(screen);
    if (unread !== undefined) return unread;
  }
  const found = foundOf(props);
  if (screen !== undefined) return `${found} on ${screen.title}`;
  const besides = components ? ` and ${counted(components, 'component')}` : '';
  return `${found} in ${looked}${besides}`;
}

function Chips({ here, shown, onShow }: ListProps) {
  return (
    <div className="ck-chips" role="group" aria-label="Show">
      <button type="button" className="dz-chip" aria-pressed={!shown} onClick={() => onShow(undefined)}>
        All {here.length}
      </button>
      {SEVERITIES.map((severity) => (
        <button
          key={severity}
          type="button"
          className="dz-chip"
          aria-pressed={shown === severity}
          onClick={() => onShow(shown === severity ? undefined : severity)}
        >
          <span className={`ck-sev is-${severity}`} aria-hidden="true" />
          {SEVERITY_NAMES[severity]} {here.filter((p) => p.severity === severity).length}
        </button>
      ))}
    </div>
  );
}

export function ProblemList(props: ListProps) {
  const { list, chosen, onPick, run, notes, foot } = props;
  return (
    <section className="ck-list" aria-label="Problems">
      <h2 className="ck-head">{headingOf(props)}</h2>
      {run}
      {props.here.length > 0 && <Chips {...props} />}
      <div className="ck-scroll">
        {notes}
        <ol className="ck-probs">
          {list.map((problem) => (
            <li key={problem.key}>
              <button
                type="button"
                className="ck-prob"
                aria-current={problem.key === chosen}
                onClick={() => onPick(problem.key)}
              >
                <Badge severity={problem.severity} />
                <span className="ck-said">
                  <b>{problem.title}</b>
                  <span>{problem.where}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {foot}
      </div>
    </section>
  );
}
