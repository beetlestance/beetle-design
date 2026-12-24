/* Coverage of a design: every screen × state × content profile, what the checks found in it, and
   why a claimed one does not load. A profile a screen does not claim is not claimed, never a
   failure. */
import { Link, useSearchParams } from 'react-router-dom';
import { thisBrowser } from '../../app/browser.js';
import { resultOf, type CheckJob } from './checkStore.js';
import { Announced, Unchecked } from './DesignFindings.js';
import { DesignTop } from './DesignTop.js';
import { findingsOf, plural } from './findings.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { useCheckPlan, type CheckedPlan } from './useChecks.js';
import { comboKey, type Combination } from './useCoverage.js';
import { carried, screenPath } from './view.js';
import { versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const titleOf = (screen: ScreenDef, state: StateDef) => `${screen.title} · ${stateName(state.id)}`;

type Outcome =
  | { kind: 'checking' }
  | { kind: 'unchecked' }
  | { kind: 'fails'; reason: string }
  | { kind: 'checked'; errors: number; others: number };

const fails = (reason: string | null): Outcome => ({ kind: 'fails', reason: reason ?? 'no reason given' });

function checkedOf(plan: CheckedPlan, jobs: CheckJob[]): Outcome {
  const answers = jobs.map((job) => resultOf(plan.results, job));
  if (jobs.length === 0 || !answers.every((a) => a !== undefined)) return { kind: 'checking' };
  const missed = answers.find((a) => a.reason !== null);
  if (missed?.loads === false) return fails(missed.reason);
  const found = findingsOf(jobs, plan.results);
  const errors = found.filter((f) => f.severity === 'error').length;
  // Errors found elsewhere in the combination are said even when a part was not checked.
  if (missed && errors === 0) return { kind: 'unchecked' };
  return { kind: 'checked', errors, others: found.length - errors };
}

function outcomeOf({ coverage }: ReadyWorkspace, plan: CheckedPlan, combo: Combination): Outcome {
  const loaded = coverage.results.get(combo.key);
  return loaded && !loaded.ok ? fails(loaded.reason) : checkedOf(plan, plan.byCombo.get(combo.key) ?? []);
}

function badgeOf(outcome: Outcome): [tone: string, text: string] {
  if (outcome.kind === 'checking') return ['', 'checking'];
  if (outcome.kind === 'unchecked') return ['is-warn', 'not checked'];
  if (outcome.kind === 'fails') return ['is-fail', 'does not load'];
  const { errors, others } = outcome;
  if (errors > 0)
    return ['is-fail', others > 0 ? `${plural(errors, 'error')}, ${others} other` : plural(errors, 'error')];
  return others > 0 ? ['is-warn', plural(others, 'finding')] : ['is-ok', 'nothing found'];
}

interface Row {
  combo: Combination;
  outcome: Outcome;
}

function useOpen(workspace: ReadyWorkspace) {
  const [params] = useSearchParams();
  return ({ screen, state, profile }: Combination) =>
    screenPath(workspace.project, screen.id) + carried(params, { state: state.id, profile, panel: 'checks' });
}

function Table({ workspace, rows }: { workspace: ReadyWorkspace; rows: Map<string, Row> }) {
  const { design } = workspace;
  const open = useOpen(workspace);
  const cell = (row: Row | undefined, title: string, profile: string) => {
    if (!row) return <span className="dz-nc">not claimed</span>;
    const [tone, text] = badgeOf(row.outcome);
    return (
      <Link className={`dz-badge ${tone}`} to={open(row.combo)} aria-label={`${title}, ${profile}: ${text}`}>
        {text}
      </Link>
    );
  };
  return (
    <table className="dz-cvtable">
      <thead>
        <tr>
          <th scope="col">State</th>
          {design.file.profiles.map((p) => (
            <th key={p.id} scope="col">
              {p.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {design.screens.flatMap((screen) =>
          screen.states.map((state) => (
            <tr key={`${screen.id}/${state.id}`}>
              <th scope="row">{titleOf(screen, state)}</th>
              {design.file.profiles.map((p) => (
                <td key={p.id}>
                  {cell(rows.get(comboKey(screen.id, state.id, p.id)), titleOf(screen, state), p.label)}
                </td>
              ))}
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}

function Failure({ workspace, combo, reason }: { workspace: ReadyWorkspace; combo: Combination; reason: string }) {
  const open = useOpen(workspace);
  const { screen, state, profile } = combo;
  return (
    <li className="dz-cvfail">
      <div>
        <b>{titleOf(screen, state)}</b>
        <span className="dz-badge">{profile}</span>
        <Link className="btn ghost" to={open(combo)} aria-label={`Open ${titleOf(screen, state)}, ${profile}`}>
          Open
        </Link>
      </div>
      <p>{reason}</p>
      <p className="dz-cvmeta">
        states.json · {screen.id} · {state.id} · start {state.open === null ? 'none' : `open: ${state.open}`}
      </p>
    </li>
  );
}

function Counts({ rows }: { rows: Row[] }) {
  const count = (is: (outcome: Outcome) => boolean) => rows.filter((r) => is(r.outcome)).length;
  const fails = count((o) => o.kind === 'fails');
  const counts: [number, string][] = [
    [rows.length, 'claimed'],
    [count((o) => o.kind === 'checked' && o.errors > 0), 'with errors'],
    [fails, fails === 1 ? 'does not load' : 'do not load'],
    [count((o) => o.kind === 'checked' && o.errors + o.others === 0), 'with nothing found'],
  ];
  return (
    <p className="dz-counts">
      {counts.map(([n, what]) => (
        <span key={what}>
          <b>{n}</b> {what}
        </span>
      ))}
    </p>
  );
}

function leadOf(plan: CheckedPlan, label: string, loaded: string): string {
  if (!plan.settled) return `Opening every state of ${label}: ${loaded}…`;
  if (!plan.finished) return `Checking ${plan.done} of ${plan.jobs.length} combinations of ${label}…`;
  return `Every state and content profile ${label} claims, checked in ${thisBrowser}: layout at each width, colour in each skin.`;
}

export function DesignCoverage({ workspace }: { workspace: ReadyWorkspace }) {
  const plan = useCheckPlan(workspace);
  const { combos, results } = workspace.coverage;
  const rows = combos.map((combo) => ({ combo, outcome: outcomeOf(workspace, plan, combo) }));
  const failed = rows.flatMap(({ combo, outcome }) => (outcome.kind === 'fails' ? [{ combo, ...outcome }] : []));
  const label = versionLabel(workspace.answer.versions, workspace.version);
  const loaded = `${combos.filter((c) => results.has(c.key)).length} of ${combos.length}`;
  return (
    <>
      <DesignTop workspace={workspace} view="coverage" />
      <main id="design-main" className="rv-main dz-page dz-checked">
        <h1>Coverage</h1>
        <Announced plan={plan} />
        <p className="ls-lead">{leadOf(plan, label, loaded)}</p>
        <Counts rows={rows} />
        <Unchecked workspace={workspace} plan={plan} />
        <div className="dz-cvscroll">
          <Table workspace={workspace} rows={new Map(rows.map((r) => [r.combo.key, r]))} />
        </div>
        {failed.length > 0 && (
          <section aria-labelledby="dz-fails">
            <h2 id="dz-fails">
              Does not load <span>{failed.length}</span>
            </h2>
            <ul className="dz-cvlist">
              {failed.map(({ combo, reason }) => (
                <Failure key={combo.key} workspace={workspace} combo={combo} reason={reason} />
              ))}
            </ul>
          </section>
        )}
      </main>
      {plan.runner}
    </>
  );
}
