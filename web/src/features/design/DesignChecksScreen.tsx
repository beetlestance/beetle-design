/* Checks of a design: one list of what is wrong with every screen and state, from this browser's
   checks, the states that do not load and Break UI. */
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { Message } from '../../components/Message.js';
import { ChecksView, type Former } from '../checks/ChecksView.js';
import { LineFold } from '../checks/LineFold.js';
import { counted, type ScreenRef } from '../checks/problems.js';
import { useSides } from '../sides/context.js';
import { breakProblems } from './breakUi/breakProblems.js';
import { DesignRun } from './breakUi/DesignRun.js';
import { useRows } from './breakUi/rows.js';
import { isGoing } from './breaking/findings.js';
import { useContents } from './breaking/store.js';
import { SortedList } from './breakUi/SortedList.js';
import { checkProblems } from './checkProblems.js';
import { foundIn, resultOf, retry } from './checkStore.js';
import { COMPONENTS_ROW, useComponentProblems } from './componentProblems.js';
import { DesignTop } from './DesignTop.js';
import { stateName } from './model.js';
import { showProblem, type DesignProblem } from './showProblem.js';
import { useInUse } from './stylesInUse/inUse.js';
import { STYLES_ROW, styleProblems } from './stylesInUse/problems.js';
import { StylesInUse } from './stylesInUse/StylesInUse.js';
import { useCheckPlan, type CheckedPlan } from './useChecks.js';
import { useComponentChecks } from './useComponentChecks.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import { versionLabel } from './versions.js';
import { WAYS_ROW } from './wayProblems.js';
import { useWayProblems } from './ways.js';
import { listedProblems } from './checkList.js';
import type { ReadyWorkspace } from './workspace.js';

/** While the checks run: the states are opened first, then each combination is checked, and the bar
    says how far the one at hand is. */
function Going({ plan, label, waiting }: { plan: CheckedPlan; label: string; waiting: string | undefined }) {
  const { combos, results } = plan.coverage;
  return (
    <div className="ck-note ck-going">
      <p>
        {plan.settled
          ? `Checking ${plan.done} of ${plan.jobs.length} combinations of ${label}…`
          : `Opened ${results.size} of ${combos.length} states of ${label}…`}
      </p>
      <progress
        className="bk-bar"
        aria-label={plan.settled ? 'Checks done' : 'States opened'}
        max={Math.max(1, plan.settled ? plan.jobs.length : combos.length)}
        value={plan.settled ? plan.done : results.size}
      />
      {/* The status is a live region that stays, so that each change of it is said; the button is beside
          it, not in it. */}
      {!plan.settled && (
        <div className="ck-again">
          <span role="status">{plan.status}</span>
          {plan.status && (
            <button type="button" className="btn ghost" onClick={plan.retryCoverage}>
              Retry now
            </button>
          )}
        </div>
      )}
      {(plan.settled || !plan.status) && waiting !== undefined && <div>{`${waiting} · checking`}</div>}
    </div>
  );
}

/** How far the checks are, and what they could not check: never counted as clean. */
function Notes({ workspace, plan }: { workspace: ReadyWorkspace; plan: CheckedPlan }) {
  const label = versionLabel(workspace.answer.versions, workspace.version);
  const waiting = plan.jobs.find((job) => !resultOf(plan.results, job));
  const missed = plan.jobs.find((job) => {
    const result = resultOf(plan.results, job);
    return result?.loads && result.reason !== null;
  });
  return (
    <>
      {!plan.finished && <Going plan={plan} label={label} waiting={waiting?.screen.title} />}
      {missed && (
        <div className="ck-note ck-missed" role="alert">
          <span className="ck-sev" aria-hidden="true" />
          {counted(plan.unchecked, 'combination')} could not be checked.
          <button type="button" className="btn ghost" onClick={() => retry(workspace.design.versionId)}>
            Check again
          </button>
          <div>{`${missed.screen.title} · ${stateName(missed.state.id)} · not checked`}</div>
        </div>
      )}
    </>
  );
}

/** Which browser found what is listed, once every check is done. */
function CheckedIn({ plan }: { plan: CheckedPlan }) {
  if (!plan.finished) return null;
  return (
    <p className="ck-note ck-checked">{`Checked in ${foundIn(plan.results.values())}. Another browser may differ.`}</p>
  );
}

/** Screens the implementation has and the design does not. */
function NotInDesign({ workspace }: { workspace: ReadyWorkspace }) {
  const [params] = useSearchParams();
  const sides = useSides();
  const lines = (sides.pairing?.groups ?? []).flatMap((g) =>
    g.units
      .filter((u) => u.item && u.ref === undefined)
      .map((u) => ({
        key: u.key,
        title: u.name,
        detail: '',
        to: screenPath(workspace.project, g.id) + carried(params, { case: u.key }),
      })),
  );
  return (
    <LineFold
      title="Not in the design"
      listed
      lines={lines}
      note={<p className="ck-note">The implementation has it; the design does not.</p>}
    />
  );
}

/** A screen of the table's former link: `screen/state|profile~skin,viewport`. */
const former: Former = (params) => {
  const cell = params.get('cell');
  return cell === null ? undefined : { cell: undefined, of: cell.split('/')[0] };
};

/** A screen is not clean while a state of it is not checked. */
function screensOf({ design }: ReadyWorkspace, plan: CheckedPlan): ScreenRef[] {
  return design.screens.map(({ id, title }) => {
    const unchecked = plan.jobs.some((job) => {
      const result = resultOf(plan.results, job);
      return job.screen.id === id && result?.loads && result.reason !== null;
    });
    return { id, title, note: unchecked ? 'not checked' : undefined };
  });
}

const OWN_ROWS = [
  { id: COMPONENTS_ROW, title: 'Components' },
  { id: STYLES_ROW, title: 'Styles' },
];

/** A row of its own for what is on no screen, only where there is some. */
const ownRows = (problems: readonly DesignProblem[]): ScreenRef[] =>
  [...OWN_ROWS, WAYS_ROW].filter((row) => problems.some((p) => p.screen === row.id));

/** Whether something that lists problems is still at work. */
const stillLooking = (waits: boolean[], rows: ReturnType<typeof useRows>) =>
  waits.includes(true) || rows.some((r) => isGoing(r.result));

/** What was looked at: the states, and in a design without screens its components' pages. */
const checkedSaid = (states: number, pages: number) =>
  states === 0 && pages > 0 ? counted(pages, 'component') : counted(states, 'state');

const waitsFor = (done: boolean) => (done ? undefined : true);

export function DesignChecksScreen({ workspace }: { workspace: ReadyWorkspace }) {
  const [params, change] = useQueryChange();
  const plan = useCheckPlan(workspace);
  const rows = useRows(workspace);
  const { design } = workspace;
  // Break UI's part of the list comes once every screen is worked out, which the view waits for.
  const worked = useContents(design, true);
  const ofComponents = useComponentProblems(design);
  // Styles in use shows the link's theme, else the design's of the reader's own.
  const inUse = useInUse(design, plan, lookOf(design, params, useTheme()).skin.id);
  const ofStyles = useMemo(() => styleProblems(design, inUse), [design, inUse]);
  const ways = useWayProblems(workspace);
  const parts = useComponentChecks(design);
  const problems: DesignProblem[] = listedProblems({
    ways: ways.problems,
    checks: [...checkProblems(design, plan, plan.coverage), ...parts.problems],
    breaks: breakProblems(design, rows),
    components: ofComponents ?? [],
    styles: ofStyles,
  });
  const states = design.screens.reduce((n, s) => n + s.states.length, 0);
  // A component's finding is looked at on its page, which the design with the pages added draws.
  const at = { workspace, params, results: plan.results, boards: parts.design };
  const of = params.get('of');
  const breaking = rows.some((r) => (of === null || r.screen.id === of) && isGoing(r.result));
  const untried = rows.length > 0 && rows.every((r) => r.result.state === 'none');
  return (
    <>
      <DesignTop workspace={workspace} view="checks" />
      <main id="design-main" className="ck" aria-label="Checks" data-pending={waitsFor(worked)}>
        <h1 className="sr-only">{`${workspace.answer.project.name}: Checks`}</h1>
        <p className="sr-only" role="status">
          {plan.finished && inUse.done && parts.finished
            ? `Checked. ${counted(problems.length, 'problem')}.`
            : 'Checking this version.'}
        </p>
        <ChecksView
          screens={[...screensOf(workspace, plan), ...ownRows(problems)]}
          other={{
            label: 'Styles in use',
            shown: params.get('page') === 'styles',
            onPick: () => change({ page: 'styles', of: undefined, problem: undefined, show: undefined }),
            page: <StylesInUse workspace={workspace} inUse={inUse} />,
          }}
          components={ofComponents?.filter((p) => p.source === 'unused').length}
          problems={problems}
          states={states}
          pages={parts.pages}
          pending={stillLooking([!plan.finished, !parts.finished, !inUse.done, !ofComponents, ways.pending], rows)}
          soFar={breaking}
          run={<DesignRun workspace={workspace} rows={rows} of={of} />}
          notes={<Notes workspace={workspace} plan={plan} />}
          foot={
            <>
              <CheckedIn plan={plan} />
              <SortedList workspace={workspace} />
              <NotInDesign workspace={workspace} />
            </>
          }
          nothing={
            <Message art="empty" title="Nothing found">
              <p>{`${checkedSaid(states, parts.pages)}, checked in ${foundIn(plan.results.values())}.`}</p>
              {untried && <p>{`Break all ${counted(rows.length, 'screen')} to try other content.`}</p>}
            </Message>
          }
          onScreen={(screen) => (
            <Message
              art={screen.note ? undefined : 'empty'}
              title={screen.note ? 'Not all of this screen was checked' : 'Nothing found on this screen'}
            />
          )}
          show={(problem, place) => showProblem(at, problem, place)}
          former={former}
        />
      </main>
      {plan.runner}
      {parts.runner}
    </>
  );
}
