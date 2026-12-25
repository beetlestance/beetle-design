/* Checks of the screenshots: what the bundle claims against what it holds, and what the uploaded
   scans found, one cell per state, theme and size. A shot without a scan record is "not scanned",
   never clean. */
import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MISSING, UNSCANNED, cellOf, type Cell, type Column, type Group } from '../../checks/cells.js';
import { cellParam, ChecksTable, type Found } from '../../checks/ChecksPage.js';
import { Lines } from '../../checks/Lines.js';
import { useSides } from '../../sides/context.js';
import type { Group as ScreenGroup, Unit } from '../../sides/pairing.js';
import { versionLabel } from '../../design/versions.js';
import { FindingDetails } from '../FindingDetails.js';
import { useRevisionName } from '../revisions.js';
import { Guide, useScreenGuide } from '../Guide.js';
import type { Finding, ReviewModel, Shot } from '../model.js';
import { reviewSearch, screenKeys, useScreen } from '../ScreenTabs.js';
import { ScreenTop } from '../ScreenTop.js';
import { labelOf } from '../selection.js';
import { useScreenGroups } from '../screens.js';
import { coverageOf } from './coverage.js';

const columnsOf = (model: ReviewModel): (Column & { skin: string; viewport: string })[] =>
  model.skins.flatMap((skin) =>
    model.viewports.map((viewport) => ({
      key: `${skin.id},${viewport.id}`,
      skin: skin.id,
      viewport: viewport.id,
      label: `${skin.label} · ${viewport.label}`,
    })),
  );

type At = ReturnType<typeof columnsOf>[number];

const shotsAt = (model: ReviewModel, caseId: string, at: At): Shot[] =>
  model.shotsOf(caseId).filter((s) => s.skin === at.skin && s.viewport === at.viewport);

const findingsAt = (model: ReviewModel, shots: Shot[]): Finding[] => shots.flatMap((s) => model.findingsOf(s.id));

const WARN: Finding['impact'] = 'moderate';

/** A state the design has and nothing implements is missing everywhere. */
function cellFor(model: ReviewModel, unit: Unit, at: At): Cell | undefined {
  const { item } = unit;
  if (!item) return MISSING;
  const shots = shotsAt(model, item.id, at);
  if (shots.length === 0) {
    if (model.problemsOf(item.id).notCaptured !== undefined) return { kind: 'uncaptured', word: 'not captured' };
    const expected = model.problemsOf(item.id).missing;
    return expected.some((m) => m.skin === at.skin && m.viewport === at.viewport) ? MISSING : undefined;
  }
  const found = findingsAt(model, shots);
  if (found.length === 0) return shots.every((s) => model.scanned(s.id)) ? cellOf(0, 0, 0) : UNSCANNED;
  const errors = found.filter((f) => f.impact === 'critical' || f.impact === 'serious').length;
  const warnings = found.filter((f) => f.impact === WARN).length;
  return cellOf(errors, warnings, found.length - errors - warnings);
}

const groupsFor = (model: ReviewModel, screens: ScreenGroup[], columns: At[]): Group[] =>
  screens.map((screen) => ({
    id: screen.id,
    title: screen.title,
    rows: screen.units.map((unit) => ({
      key: unit.key,
      title: unit.title,
      cells: columns.map((at) => cellFor(model, unit, at)),
    })),
  }));

/** Why a cell with no finding has none. */
function said(model: ReviewModel, unit: Unit | undefined, shots: Shot[], at: At): string {
  if (!unit?.item) return 'This state is not implemented yet.';
  const where = `${labelOf(model.skins, at.skin)} · ${labelOf(model.viewports, at.viewport)}`;
  const reason = model.problemsOf(unit.item.id).notCaptured;
  if (reason !== undefined) return `Not captured: ${reason}`;
  if (shots.length === 0) return `The bundle expects a screenshot in ${where} and has none.`;
  return shots.every((s) => model.scanned(s.id))
    ? 'The scan found nothing on this screenshot.'
    : 'This screenshot was not scanned, so it may still have problems.';
}

function useFound(model: ReviewModel, screens: ScreenGroup[], columns: At[]) {
  const [params] = useSearchParams();
  return (row: string, column: string): Found => {
    const unit = screens.flatMap((s) => s.units).find((u) => u.key === row);
    const at = columns.find((c) => c.key === column) as At;
    const shots = unit?.item ? shotsAt(model, unit.item.id, at) : [];
    const found = findingsAt(model, shots);
    const first = shots.find((s) => model.findingsOf(s.id).length > 0) ?? shots[0];
    const keep = new URLSearchParams(params);
    keep.delete('cell');
    keep.delete('show');
    return {
      count: shots.length > 0 ? found.length : undefined,
      to: unit?.item && first ? reviewSearch(keep, { case: unit.item.id, shot: first.id }) : undefined,
      body:
        found.length > 0 ? (
          <div className="fd-list">
            {found.map((f, i) => (
              <FindingDetails key={i} model={model} finding={f} where={false} />
            ))}
          </div>
        ) : (
          <p className="ck-said">{said(model, unit, shots, at)}</p>
        ),
    };
  };
}

/** Missing shots and unscanned ones are cells; the rest are lists. */
const IN_TABLE = new Set(['missing', 'unscanned']);

function Extras({ model, screens }: { model: ReviewModel; screens: ScreenGroup[] }) {
  const [params] = useSearchParams();
  const sides = useSides();
  const nameOf = (caseId: string) => screens.flatMap((s) => s.units).find((u) => u.item?.id === caseId)?.name ?? caseId;
  const to = (caseId: string, shot?: string) => reviewSearch(params, { case: caseId, shot });
  const other = sides.pairing ? screens.flatMap((s) => s.units).filter((u) => u.item && u.ref === undefined) : [];
  return (
    <div className="ck-extras">
      {coverageOf(model)
        .filter((g) => !IN_TABLE.has(g.id))
        .map((g) => (
          <Lines
            key={g.id}
            title={g.title}
            lines={g.entries.map((e) => ({
              key: e.key,
              title: nameOf(e.caseId),
              detail: e.detail,
              to: to(e.caseId, e.shot),
            }))}
          />
        ))}
      <Lines
        title="Not in the design"
        lines={other.map((u) => ({
          key: u.key,
          title: u.name,
          detail: `No state of the design is named “${u.key}”.`,
          to: to(u.key),
        }))}
      />
    </div>
  );
}

function useLead(model: ReviewModel): string {
  const { answer, version, pairing } = useSides();
  const name = useRevisionName(model.project.id)(model.revision.id, model.revision.label);
  const against = answer && version && pairing ? ` against design ${versionLabel(answer.versions, version)}` : '';
  return `Revision ${name}${against}. Scans come with the screenshots.`;
}

/** An old link to Findings or Coverage is rewritten to Checks; a finding it names opens its cell. */
function useOldAddress(model: ReviewModel, screens: ScreenGroup[]) {
  const [params, setParams] = useSearchParams();
  const finding = params.get('finding');
  const old = params.get('view') !== 'checks' || finding !== null;
  useEffect(() => {
    if (!old) return;
    const next = new URLSearchParams(params);
    next.set('view', 'checks');
    next.delete('finding');
    const shot = finding ? model.shotById(model.findingByKey(finding)?.shot ?? '') : undefined;
    const unit = shot && screens.flatMap((s) => s.units).find((u) => u.item?.id === shot.case);
    if (shot && unit) next.set('cell', cellParam(unit.key, `${shot.skin},${shot.viewport}`));
    setParams(next, { replace: true });
  }, [old, finding, model, screens, params, setParams]);
}

export function ChecksScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [, go] = useScreen();
  const { guide, open } = useScreenGuide(screenKeys('checks', go));
  const screens = useScreenGroups(model);
  const columns = useMemo(() => columnsOf(model), [model]);
  const groups = useMemo(() => groupsFor(model, screens, columns), [model, screens, columns]);
  const found = useFound(model, screens, columns);
  const lead = useLead(model);
  const name = useRevisionName(project)(model.revision.id, model.revision.label);
  useOldAddress(model, screens);
  const guiding = guide.step !== undefined;
  const perLine = model.viewports.length;
  return (
    <div className="rv ck" data-guide={guide.part}>
      <ScreenTop project={project} model={model} guiding={guiding} onGuide={open} />
      <main id="review-main" className="rv-main ck-page" aria-label="Checks" inert={guiding}>
        <h1 className="sr-only">{`${model.project.name}: Checks`}</h1>
        <ChecksTable {...{ columns, groups, found, lead, perLine }} caption={`What was checked in ${name}`} />
        <Extras model={model} screens={screens} />
      </main>
      <Guide guide={guide} screen="checks" />
    </div>
  );
}
