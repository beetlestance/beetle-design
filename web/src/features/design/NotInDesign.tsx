/* What the implementation has and the design does not: the frame Review shows for such a case, and
   its rows in Matrix. */
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { useSides } from '../sides/context.js';
import { toImplementation } from '../sides/links.js';
import { Nothing } from '../sides/Nothing.js';
import { unmatched, type Group, type Unit } from '../sides/pairing.js';
import { DesignTop } from './DesignTop.js';
import { CELL_HEIGHT, cellWidth } from './MatrixCell.js';
import type { Design } from './model.js';
import { StatesRail } from './StatesRail.js';
import { carried, lookOf, screenPath } from './view.js';
import { versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

export function NotInDesign({ workspace, unit }: { workspace: ReadyWorkspace; unit: Unit }) {
  const sides = useSides();
  const { screen: id = '' } = useParams();
  const [params] = useSearchParams();
  const [sheet, setSheet] = useState(false);
  const { design, answer, version, project } = workspace;
  const look = lookOf(design, params, useTheme());
  const place = { key: unit.key, skin: look.skin.id, viewport: look.viewport.id };
  const label = versionLabel(answer.versions, version);
  const group = sides.pairing?.groupOf(unit.key);
  return (
    <>
      <DesignTop workspace={workspace} view="review" screen={group?.id ?? id} at={place} />
      <main id="design-main" className="rv-main dz-stage">
        <h1 className="sr-only">{`${answer.project.name}: ${unit.name}`}</h1>
        <Nothing
          caption={`${unit.name} · ${look.skin.label} · ${look.viewport.label} ${look.viewport.width}`}
          title="Not in the design"
          text={`The implementation has ${unit.name}. ${label} does not. ${unmatched(unit.key)}`}
        >
          <span className="sd-actions">
            <Link className="btn ghost" to={toImplementation(sides, 'review', params, place)}>
              See the implementation
            </Link>
            <button type="button" className="btn ghost sd-narrow" onClick={() => setSheet(true)}>
              States
            </button>
          </span>
        </Nothing>
      </main>
      <StatesRail
        project={project}
        title={group?.title ?? unit.name}
        group={group?.id}
        screen={design.screens.find((s) => s.id === group?.id)}
        current={unit.key}
        coverage={workspace.coverage}
        open={sheet}
        onClose={() => setSheet(false)}
      />
    </>
  );
}

/** A case's row in Matrix: the columns, with nothing to draw. */
function Absent(props: { project: string; group: Group; unit: Unit; columns: Columns; params: URLSearchParams }) {
  const { project, group, unit, columns, params } = props;
  const path = screenPath(project, group.id);
  return (
    <div>
      <h3 className="dz-mxlabel">{unit.title}</h3>
      <div className="dz-mxcells">
        {columns.skins.flatMap((skin) =>
          columns.viewports.map((viewport) => (
            <div
              key={`${skin.id}/${viewport.id}`}
              className="dz-cell is-idle"
              style={{ width: cellWidth(viewport), height: CELL_HEIGHT }}
            >
              <span className="dz-ph">Not in the design</span>
              <Link
                className="dz-open"
                to={path + carried(params, { case: unit.key, skin: skin.id, vp: viewport.id })}
                aria-label={`Open ${unit.name}, ${skin.label}, ${viewport.label}: not in the design`}
              />
            </div>
          )),
        )}
      </div>
    </div>
  );
}

interface Columns {
  skins: Design['file']['skins'];
  viewports: Design['file']['viewports'];
}

/** The cases of a screen that the design does not have. */
export function AbsentRows(props: { project: string; screen: string; columns: Columns; params: URLSearchParams }) {
  const { screen, ...rest } = props;
  const group = useSides().pairing?.groups.find((g) => g.id === screen);
  return group?.units
    .filter((unit) => unit.ref === undefined)
    .map((unit) => <Absent key={unit.key} {...rest} group={group} unit={unit} />);
}

/** The screens only the implementation has, after the design's. */
export function AbsentScreens(props: { project: string; columns: Columns; params: URLSearchParams }) {
  const groups = useSides().pairing?.groups.filter((g) => !g.designed) ?? [];
  return groups.map((group) => (
    <section key={group.id} className="dz-mxscreen" aria-label={`${group.title}, not in the design`}>
      <h2>
        <span className="dz-mxtitle">
          {group.title} <span>not in the design</span>
        </span>
      </h2>
      <AbsentRows {...props} screen={group.id} />
    </section>
  ));
}
