/* Coverage of a project with both sides: every state of the design, and every case it does not
   have, against the skins and viewports, before what the bundle claims. */
import { Link, useSearchParams } from 'react-router-dom';
import { versionLabel } from '../../design/versions.js';
import { useSides, type Sides } from '../../sides/context.js';
import { implementationQuery, reviewPath, shotFor } from '../../sides/links.js';
import type { Unit } from '../../sides/pairing.js';
import type { ReviewModel } from '../model.js';
import { withChange } from '../ScreenTabs.js';

interface Column {
  /** `skin,viewport` in the design's ids. */
  look: string;
  skin: string;
  viewport: string;
  label: string;
}

type Outcome = 'captured' | 'not captured' | 'missing';

const TONE: Record<Outcome, string> = { captured: 'is-ok', 'not captured': 'is-warn', missing: '' };

function columnsOf(sides: Sides): Column[] {
  const file = sides.design?.file;
  return (file?.skins ?? []).flatMap((skin) =>
    (file?.viewports ?? []).map((viewport) => ({
      look: `${skin.id},${viewport.id}`,
      skin: skin.id,
      viewport: viewport.id,
      label: `${skin.label} · ${viewport.label}`,
    })),
  );
}

const outcomeOf = (sides: Sides, unit: Unit, column: Column): Outcome =>
  !unit.item ? 'missing' : shotFor(sides, unit.item.id, column.look) ? 'captured' : 'not captured';

const noteOf = (unit: Unit) =>
  !unit.item
    ? 'Not implemented yet'
    : unit.ref === undefined
      ? `Not in the design: no state is named “${unit.item.id}”`
      : undefined;

function useRows() {
  const sides = useSides();
  const units = sides.pairing?.groups.flatMap((g) => g.units) ?? [];
  const columns = columnsOf(sides);
  const rows = units.map((unit) => ({ unit, cells: columns.map((c) => outcomeOf(sides, unit, c)) }));
  return { sides, columns, rows };
}

type Rows = ReturnType<typeof useRows>['rows'];

function Counts({ rows }: { rows: Rows }) {
  const cells = rows.flatMap((r) => r.cells);
  const n = (outcome: Outcome) => cells.filter((c) => c === outcome).length;
  const absent = rows.filter((r) => !r.unit.item).length;
  const counts: [number, string][] = [
    [n('captured'), 'captured'],
    [n('not captured'), 'not captured'],
    [absent, `${absent === 1 ? 'state' : 'states'} not implemented`],
    [rows.filter((r) => r.unit.item && r.unit.ref === undefined).length, 'not in the design'],
  ];
  return (
    <p className="dz-counts">
      {counts.map(([count, what]) => (
        <span key={what}>
          <b>{count.toLocaleString()}</b> {what}
        </span>
      ))}
    </p>
  );
}

/** The lead's words, once the design is known. */
export function useSideLead(model: ReviewModel): string | undefined {
  const { answer, version, pairing } = useSides();
  if (!answer || !version || !pairing) return undefined;
  return `What ${model.revision.label} holds against the states, skins and widths of design ${versionLabel(answer.versions, version)}.`;
}

export function SideCoverage() {
  const { sides, columns, rows } = useRows();
  const [params] = useSearchParams();
  if (!sides.pairing) return null;
  const to = (unit: Unit, { skin, viewport }: Column) => {
    const query = implementationQuery(sides, { key: unit.key, skin, viewport });
    return `${reviewPath(sides.project)}?${withChange(params, { ...query, view: undefined })}`;
  };
  return (
    <section className="sd-coverage" aria-label="Against the design">
      <Counts rows={rows} />
      <div className="dz-cvscroll">
        <table className="dz-cvtable">
          <thead>
            <tr>
              <th scope="col">State</th>
              {columns.map((c) => (
                <th key={c.look} scope="col">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ unit, cells }) => (
              <tr key={unit.key}>
                <th scope="row">
                  {unit.name}
                  {noteOf(unit) && <small>{noteOf(unit)}</small>}
                </th>
                {columns.map((c, i) => {
                  const outcome = cells[i] ?? 'missing';
                  return (
                    <td key={c.look}>
                      <Link
                        className={`dz-badge ${TONE[outcome]}`}
                        to={to(unit, c)}
                        aria-label={`${unit.name}, ${c.label}: ${outcome}`}
                      >
                        {outcome}
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
