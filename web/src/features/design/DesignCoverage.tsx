/* Coverage of a design: every screen × state × content profile, and why a claimed one does not
   load. A profile a screen does not claim is not claimed, never a failure. */
import { Link, useSearchParams } from 'react-router-dom';
import { DesignTop } from './DesignTop.js';
import { stateName, type Design, type ScreenDef, type StateDef } from './model.js';
import { comboKey, type Combination, type Coverage } from './useCoverage.js';
import { carried, screenPath } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const titleOf = (screen: ScreenDef, state: StateDef) => `${screen.title} · ${stateName(state.id)}`;

function Cell({ coverage, combo }: { coverage: Coverage; combo: string | undefined }) {
  if (combo === undefined) return <span className="dz-nc">not claimed</span>;
  const result = coverage.results.get(combo);
  if (!result) return <span className="dz-badge">checking</span>;
  return result.ok ? (
    <span className="dz-badge is-ok">loads · {result.ms} ms</span>
  ) : (
    <span className="dz-badge is-fail">fails</span>
  );
}

function Failure({ workspace, combo, reason }: { workspace: ReadyWorkspace; combo: Combination; reason: string }) {
  const [params] = useSearchParams();
  const { screen, state, profile } = combo;
  const to = screenPath(workspace.project, screen.id) + carried(params, { state: state.id, profile });
  return (
    <li className="dz-cvfail">
      <div>
        <b>{titleOf(screen, state)}</b>
        <span className="dz-badge">{profile}</span>
        <Link className="btn ghost" to={to} aria-label={`Open ${titleOf(screen, state)}, ${profile}`}>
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

function Table({ design, coverage }: { design: Design; coverage: Coverage }) {
  const { profiles } = design.file;
  return (
    <table className="dz-cvtable">
      <thead>
        <tr>
          <th scope="col">Screen · state</th>
          {profiles.map((p) => (
            <th key={p.id} scope="col">
              {p.id}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {design.screens.flatMap((screen) =>
          screen.states.map((state) => (
            <tr key={`${screen.id}/${state.id}`}>
              <th scope="row">{titleOf(screen, state)}</th>
              {profiles.map((p) => (
                <td key={p.id}>
                  <Cell
                    coverage={coverage}
                    combo={screen.profiles.includes(p.id) ? comboKey(screen.id, state.id, p.id) : undefined}
                  />
                </td>
              ))}
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}

export function DesignCoverage({ workspace }: { workspace: ReadyWorkspace }) {
  const { coverage, design } = workspace;
  const { combos, results, at } = coverage;
  const failed = combos.flatMap((combo) => {
    const result = results.get(combo.key);
    return result && !result.ok ? [{ combo, reason: result.reason ?? 'no reason given' }] : [];
  });
  const done = combos.filter((c) => results.has(c.key)).length;
  return (
    <>
      <DesignTop workspace={workspace} view="coverage" />
      <main id="design-main" className="rv-main dz-page">
        <h1>Coverage</h1>
        <p className="dz-counts" role="status">
          <span>
            <b>{combos.length}</b> claimed
          </span>
          <span>
            <b>{done - failed.length}</b> load
          </span>
          <span>
            <b>{failed.length}</b> fail
          </span>
          <span>
            {done < combos.length
              ? `checking ${done} of ${combos.length}…`
              : `checked in this browser · ${time.format(at)}`}
          </span>
        </p>
        <div className="dz-covgrid">
          <section aria-labelledby="dz-fails">
            <h2 id="dz-fails">
              <span className="dz-badge is-fail">Does not load</span> <span>{failed.length}</span>
            </h2>
            {failed.length ? (
              <ul className="dz-cvlist">
                {failed.map(({ combo, reason }) => (
                  <Failure key={combo.key} workspace={workspace} combo={combo} reason={reason} />
                ))}
              </ul>
            ) : (
              <p className="dz-cvok">
                {done < combos.length ? 'No failure so far.' : 'Every claimed combination loads.'}
              </p>
            )}
          </section>
          <section aria-labelledby="dz-all">
            <h2 id="dz-all">
              <span className="dz-badge is-ok">Screen × state × profile</span> <span>{combos.length}</span>
            </h2>
            <div className="dz-cvscroll">
              <Table design={design} coverage={coverage} />
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
