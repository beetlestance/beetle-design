/* Checks of a design: every screen and state, its empty and extreme content as rows under it, a
   column per skin and width, what this browser's checks found in each. Under the table what does
   not load, Try content and what was sorted. A profile a screen does not claim has no row. */
import { useSearchParams } from 'react-router-dom';
import { thisBrowser } from '../../app/browser.js';
import { cellOf, type Cell, type Column, type Group } from '../checks/cells.js';
import { ChecksTable, type Found } from '../checks/ChecksPage.js';
import { Chip } from '../checks/Chip.js';
import { Lines } from '../checks/Lines.js';
import { CopySelector } from '../review/FindingDetails.js';
import { useSides } from '../sides/context.js';
import { resultOf, retry, type CheckJob, type Viewport } from './checkStore.js';
import { DesignTop } from './DesignTop.js';
import { byColour, elementOf, findingsOf, plural, type Finding } from './findings.js';
import { stateName } from './model.js';
import { SortedList } from './trying/SortedList.js';
import { TryContent } from './trying/TryContent.js';
import { useCheckPlan, type CheckedPlan } from './useChecks.js';
import { comboKey, type Combination } from './useCoverage.js';
import { carried, screenPath } from './view.js';
import { versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

interface At extends Column {
  skin: string;
  viewport: Viewport;
}

const columnsOf = ({ design }: ReadyWorkspace): At[] =>
  design.file.skins.flatMap((skin) =>
    [...design.file.viewports]
      .sort((a, b) => b.width - a.width)
      .map((viewport) => ({
        key: `${skin.id},${viewport.id}`,
        skin: skin.id,
        viewport,
        label: `${skin.label} · ${viewport.label}`,
      })),
  );

/** The jobs that answer for one skin and width: the layout is checked at each width in the first
    skin, the colours of each other skin at the widest only, where its own job is all there is. */
function jobsAt(workspace: ReadyWorkspace, plan: CheckedPlan, combo: string, at: At) {
  const jobs = plan.byCombo.get(combo) ?? [];
  const first = workspace.design.file.skins[0]?.id;
  const layout = jobs.find((j) => j.skin === first && j.viewport.id === at.viewport.id);
  const colour = at.skin === first ? undefined : jobs.find((j) => j.skin === at.skin);
  return { layout, colour };
}

function findingsAt(plan: CheckedPlan, layout: CheckJob, colour: CheckJob | undefined): Finding[] {
  if (!colour) return findingsOf([layout], plan.results);
  const shape = findingsOf([layout], plan.results).filter((f) => !byColour(f));
  const hue = findingsOf([colour], plan.results);
  const have = new Set(hue.map((f) => f.key));
  return [...hue, ...shape.filter((f) => !have.has(f.key))];
}

const UNLOADABLE: Cell = { kind: 'unloadable', word: 'does not load' };
const CHECKING: Cell = { kind: 'checking', word: 'checking' };

function cellFor(workspace: ReadyWorkspace, plan: CheckedPlan, combo: string, at: At): Cell {
  if (workspace.coverage.results.get(combo)?.ok === false) return UNLOADABLE;
  const { layout, colour } = jobsAt(workspace, plan, combo, at);
  if (!layout) return CHECKING;
  const answers = [layout, ...(colour ? [colour] : [])].map((job) => resultOf(plan.results, job));
  if (!answers.every((a) => a !== undefined)) return CHECKING;
  if (answers.some((a) => !a.loads)) return UNLOADABLE;
  const found = findingsAt(plan, layout, colour);
  const count = (severity: Finding['severity']) => found.filter((f) => f.severity === severity).length;
  // Errors found elsewhere are said even when a part was not checked.
  if (count('error') === 0 && answers.some((a) => a.reason !== null)) return { kind: 'unchecked', word: 'not checked' };
  return cellOf(count('error'), count('warning'), count('notice'));
}

/** A state's row for its first profile, then one under it for each other profile the screen claims. */
function rowsOf({ design }: ReadyWorkspace): { screen: string; title: string; rows: [Combination, string][] }[] {
  const profiles = design.file.profiles;
  return design.screens.map((screen) => ({
    screen: screen.id,
    title: screen.title,
    rows: screen.states.flatMap((state) =>
      profiles
        .filter((p) => screen.profiles.includes(p.id))
        .map((p): [Combination, string] => {
          const combo = { key: comboKey(screen.id, state.id, p.id), screen, state, profile: p.id };
          const content = p.id === profiles[0]?.id ? '' : ` · ${p.label.toLowerCase()} content`;
          return [combo, `${stateName(state.id)}${content}`];
        }),
    ),
  }));
}

const SEVERITY = { error: 'fail', warning: 'warn', notice: 'info' } as const;

function Card({ finding: f }: { finding: Finding }) {
  const [first] = f.anchors;
  return (
    <div className="fd">
      <div className="fd-top">
        <Chip tone={SEVERITY[f.severity]}>{f.severity}</Chip>
        <code className="fd-rule">{f.rule}</code>
      </div>
      <p className="fd-msg">{f.message}</p>
      <div className="fd-where">
        <code>{elementOf(f)}</code>
        {first && <CopySelector selector={`[data-id="${first.id}"]`} />}
      </div>
    </div>
  );
}

function useFound(workspace: ReadyWorkspace, plan: CheckedPlan, columns: At[], combos: Map<string, Combination>) {
  const [params] = useSearchParams();
  return (row: string, column: string): Found => {
    const combo = combos.get(row) as Combination;
    const at = columns.find((c) => c.key === column) as At;
    const look = { state: combo.state.id, profile: combo.profile, skin: at.skin, vp: at.viewport.id };
    const to =
      screenPath(workspace.project, combo.screen.id) + carried(params, { ...look, panel: 'checks', cell: undefined });
    const loaded = workspace.coverage.results.get(row);
    const { layout, colour } = jobsAt(workspace, plan, row, at);
    const answer = layout && resultOf(plan.results, layout);
    const why = loaded?.ok === false ? loaded.reason : answer?.reason;
    if (why) return { to, body: <p className="ck-said">{why}</p> };
    if (!answer || !layout) return { to, body: <p className="ck-said">Checking…</p> };
    const found = findingsAt(plan, layout, colour);
    return {
      to,
      count: found.length,
      body:
        found.length > 0 ? (
          <div className="fd-list">
            {found.map((f) => (
              <Card key={f.key} finding={f} />
            ))}
          </div>
        ) : (
          <p className="ck-said">The checks found nothing here.</p>
        ),
    };
  };
}

function leadOf(plan: CheckedPlan, label: string): string {
  if (!plan.settled) return `Opening every state of ${label}…`;
  if (!plan.finished) return `Checking ${plan.done} of ${plan.jobs.length} combinations of ${label}…`;
  return `${label} in ${thisBrowser}. Another browser may lay it out differently.`;
}

/** Combinations that could not be checked are said, never counted as clean. */
function Unchecked({ workspace, plan }: { workspace: ReadyWorkspace; plan: CheckedPlan }) {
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

function Extras({ workspace }: { workspace: ReadyWorkspace }) {
  const [params] = useSearchParams();
  const sides = useSides();
  const { combos, results } = workspace.coverage;
  const failed = combos.flatMap((c) => {
    const result = results.get(c.key);
    if (result?.ok !== false) return [];
    const look = { state: c.state.id, profile: c.profile, panel: 'checks', cell: undefined };
    const first = c.profile === workspace.design.file.profiles[0]?.id;
    return [
      {
        key: c.key,
        title: `${c.screen.title} · ${stateName(c.state.id)}${first ? '' : ` · ${c.profile}`}`,
        detail: result.reason ?? 'no reason given',
        to: screenPath(workspace.project, c.screen.id) + carried(params, look),
      },
    ];
  });
  const groups = sides.pairing?.groups ?? [];
  const others = groups.flatMap((g) =>
    g.units
      .filter((u) => u.item && u.ref === undefined)
      .map((u) => ({
        key: u.key,
        title: u.name,
        detail: 'The implementation has it; the design does not.',
        to: screenPath(workspace.project, g.id) + carried(params, { case: u.key, cell: undefined }),
      })),
  );
  return (
    <div className="ck-extras">
      <Lines title="Does not load" lines={failed} />
      <div className="ck-extra">
        <TryContent workspace={workspace} />
        <SortedList workspace={workspace} />
      </div>
      <Lines title="Not in the design" lines={others} />
    </div>
  );
}

export function DesignChecksScreen({ workspace }: { workspace: ReadyWorkspace }) {
  const plan = useCheckPlan(workspace);
  const label = versionLabel(workspace.answer.versions, workspace.version);
  const columns = columnsOf(workspace);
  const screens = rowsOf(workspace);
  const combos = new Map(screens.flatMap((s) => s.rows.map(([c]) => [c.key, c] as const)));
  const groups: Group[] = screens.map(({ screen, title, rows }) => ({
    id: screen,
    title,
    rows: rows.map(([combo, name]) => ({
      key: combo.key,
      title: name,
      cells: columns.map((at) => cellFor(workspace, plan, combo.key, at)),
    })),
  }));
  const found = useFound(workspace, plan, columns, combos);
  return (
    <>
      <DesignTop workspace={workspace} view="checks" />
      <main id="design-main" className="rv-main ck-page">
        <h1 className="sr-only">{`${workspace.answer.project.name}: Checks`}</h1>
        <p className="sr-only" role="status">
          {plan.finished ? `Checked. ${plural(plan.findings.length, 'finding')}.` : 'Checking this version.'}
        </p>
        <Unchecked workspace={workspace} plan={plan} />
        <ChecksTable
          {...{ columns, groups, found }}
          perLine={workspace.design.file.viewports.length}
          lead={leadOf(plan, label)}
          caption={`What was checked in ${label}`}
        />
        <Extras workspace={workspace} />
      </main>
      {plan.runner}
    </>
  );
}
