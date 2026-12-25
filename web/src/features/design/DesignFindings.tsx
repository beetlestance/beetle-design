/* Findings of a design: what the checks found in every combination a version claims, by check, the
   worst first. A row opens Review where it was first seen, with the element outlined. */
import { Link, useSearchParams } from 'react-router-dom';
import { thisBrowser } from '../../app/browser.js';
import { CHECKS } from '../../../frame/protocol.js';
import { retry } from './checkStore.js';
import { DesignTop } from './DesignTop.js';
import { elementOf, plural, SEVERITY_TONE, whereOf, type Finding } from './findings.js';
import { ContentFindings } from './trying/ContentFindings.js';
import { SortedList } from './trying/SortedList.js';
import { useCheckPlan, type CheckedPlan } from './useChecks.js';
import { carried, screenPath } from './view.js';
import { versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

function Row({ workspace, finding: f }: { workspace: ReadyWorkspace; finding: Finding }) {
  const [params] = useSearchParams();
  const [at] = f.seen;
  if (!at) return null;
  const look = { state: at.state.id, profile: at.profile, skin: at.skin, vp: at.viewport.id };
  const to = screenPath(workspace.project, f.screen.id) + carried(params, { ...look, panel: 'checks', finding: f.key });
  return (
    <li>
      <Link className="dz-frow" to={to}>
        <span className="dz-fmain">
          {f.screen.title} <span>{elementOf(f)}</span>
        </span>
        <span className="dz-fmsg">{f.message}</span>
        <span className="dz-fwhere">{whereOf(workspace.design, f)}</span>
        <span className={`dz-badge ${SEVERITY_TONE[f.severity]}`}>{f.severity}</span>
      </Link>
    </li>
  );
}

const CHECKED = `Checked in ${thisBrowser}; another browser or system may lay it out differently.`;

function leadOf(plan: CheckedPlan, label: string): string {
  if (!plan.settled) return `Opening every state of ${label}…`;
  if (!plan.finished) return `Checking ${plan.done} of ${plan.jobs.length} combinations of ${label}…`;
  if (plan.findings.length === 0)
    return plan.jobs.length > plan.unchecked
      ? `Nothing found in ${plan.unchecked > 0 ? 'what could be checked of ' : ''}${label}. ${CHECKED}`
      : `Nothing in ${label} could be checked.`;
  return `${plural(plan.findings.length, 'finding')} in ${label}, worst first. ${CHECKED}`;
}

/** For a screen reader, the start and the end, not every step between. */
export const Announced = ({ plan }: { plan: CheckedPlan }) => (
  <p className="sr-only" role="status">
    {plan.finished ? `Checked. ${plural(plan.findings.length, 'finding')}.` : 'Checking this version.'}
  </p>
);

/** Combinations that could not be checked are said, never counted as clean. */
export function Unchecked({ workspace, plan }: { workspace: ReadyWorkspace; plan: CheckedPlan }) {
  if (plan.unchecked === 0) return null;
  return (
    <p className="dz-unchecked" role="alert">
      <span className="dz-sev is-error" aria-hidden="true" />
      {plural(plan.unchecked, 'combination')} could not be checked.
      <button type="button" className="btn ghost" onClick={() => retry(workspace.design.versionId)}>
        Check again
      </button>
    </p>
  );
}

export function DesignFindings({ workspace }: { workspace: ReadyWorkspace }) {
  const plan = useCheckPlan(workspace);
  const label = versionLabel(workspace.answer.versions, workspace.version);
  const fails = workspace.coverage.combos.filter((c) => workspace.coverage.results.get(c.key)?.ok === false).length;
  return (
    <>
      <DesignTop workspace={workspace} view="findings" />
      <main id="design-main" className="rv-main dz-page dz-checked">
        <h1>Findings</h1>
        <Announced plan={plan} />
        <p className="ls-lead">
          {leadOf(plan, label)}
          {plan.finished &&
            fails > 0 &&
            ` ${plural(fails, 'combination')} not checked: ${fails === 1 ? 'it does' : 'they do'} not load (Coverage).`}
        </p>
        <Unchecked workspace={workspace} plan={plan} />
        {CHECKS.map((check) => ({ check, list: plan.findings.filter((f) => f.check === check) }))
          .filter(({ list }) => list.length > 0)
          .map(({ check, list }) => (
            <section key={check} aria-label={check}>
              <h2>
                {check} <span>{list.length}</span>
              </h2>
              <ul className="dz-ftable">
                {list.map((f) => (
                  <Row key={`${f.screen.id} ${f.key}`} workspace={workspace} finding={f} />
                ))}
              </ul>
            </section>
          ))}
        <ContentFindings workspace={workspace} />
        <SortedList workspace={workspace} />
      </main>
      {plan.runner}
    </>
  );
}
