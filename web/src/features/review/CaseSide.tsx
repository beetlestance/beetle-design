/* What Review adds in a project that also has a design: the screen picker and its states, a frame
   for what is not implemented or not captured, and the way into Compare with design. */
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useProjectRole } from '../../app/account.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Sep } from '../../components/Segment.js';
import { useSides, type Sides } from '../sides/context.js';
import { implementationQuery, toDesign, WITH_PARAM, type CasePlace } from '../sides/links.js';
import { Nothing } from '../sides/Nothing.js';
import type { Group, Unit } from '../sides/pairing.js';
import { ScreenMenu } from '../sides/ScreenMenu.js';
import { SideToggle } from '../sides/SideToggle.js';
import { CaseRail } from './CaseRail.js';
import type { ReviewModel, Shot } from './model.js';
import type { Decision } from './reviewState.js';
import { withChange } from './ScreenTabs.js';
import { labelOf, orderedShots } from './selection.js';
import type { Selection } from './useSelection.js';

/** The skin and viewport on view, in the design's ids. */
const lookOf = ({ pairing }: Sides, shot: Shot | undefined, wanted: string | undefined) => {
  const [skin, viewport] = wanted?.split(',') ?? [];
  return {
    skin: shot ? pairing?.skins.toDesign(shot.skin) : skin,
    viewport: shot ? pairing?.viewports.toDesign(shot.viewport) : viewport,
  };
};

const firstOf = (group: Group) => group.units.find((u) => u.item) ?? group.units[0];

/** The place on view; undefined while the project has one side or its pairs are on their way. */
export function useCaseSide(sel: Selection) {
  const sides = useSides();
  const [sheet, setSheet] = useState(false);
  const key = sel.absent?.key ?? sel.item?.id;
  const at: CasePlace | undefined = key === undefined ? undefined : { key, shot: sel.shot, wanted: sel.uncaptured };
  const { pairing } = sides;
  if (!sides.both) return undefined;
  const group = key === undefined ? undefined : pairing?.groupOf(key);
  const open = (unit: Unit) => {
    setSheet(false);
    sel.show(implementationQuery(sides, { key: unit.key, ...lookOf(sides, sel.shot, sel.uncaptured) }));
  };
  const openScreen = (to: Group | undefined) => {
    const unit = to && firstOf(to);
    if (unit) open(unit);
  };
  return { sides, at, key, group, groups: pairing?.groups, open, openScreen, sheet, setSheet };
}

export type CaseSide = NonNullable<ReturnType<typeof useCaseSide>>;

function CaseScreens({ side, onMatrix }: { side: CaseSide; onMatrix: () => void }) {
  const { groups, group, openScreen } = side;
  if (!groups) return null;
  return (
    <ScreenMenu
      screens={groups.map((g) => ({
        id: g.id,
        title: g.title,
        absent: g.units.some((u) => u.item) ? undefined : 'not implemented',
      }))}
      current={group?.id}
      label="Screens"
      onPick={(id) => openScreen(groups.find((g) => g.id === id))}
      onAll={onMatrix}
    />
  );
}

/** The path's end in Review: the screen picker, and the narrow window's side toggle. */
export function CasePath({ side, onMatrix }: { side: CaseSide | undefined; onMatrix: () => void }) {
  if (!side) return null;
  return (
    <>
      <CaseScreens side={side} onMatrix={onMatrix} />
      <SideToggle narrow place={{ side: 'implementation', view: 'review', at: side.at }} />
    </>
  );
}

export function CaseStates(props: {
  side: CaseSide | undefined;
  hasCase: boolean;
  decisionOf: (caseId: string) => Decision | undefined;
  detailsOpen: boolean;
  onDetails: () => void;
  onMatrix: () => void;
}) {
  const { side, hasCase, onDetails, ...rest } = props;
  if (!side?.group) return null;
  return (
    <CaseRail
      {...rest}
      group={side.group}
      current={side.key}
      onPick={side.open}
      onScreen={side.openScreen}
      onDetails={hasCase ? onDetails : undefined}
      open={side.sheet}
      onClose={() => side.setSheet(false)}
    />
  );
}

/** " · Dark · Phone": the combination asked for, in the design's words. */
function askedFor({ design }: Sides, wanted: string | undefined): string {
  if (!design || !wanted) return '';
  const [skin = '', viewport = ''] = wanted.split(',');
  return ` · ${labelOf(design.file.skins, skin)} · ${labelOf(design.file.viewports, viewport)}`;
}

interface Missing {
  side: CaseSide;
  sel: Selection;
  model: ReviewModel;
}

/** What has no screenshot, in words, and the way to one the case does have. */
function missingOf({ side, sel, model }: Missing) {
  const { sides, at } = side;
  const unit = at && sides.pairing?.unitOf(at.key);
  const name = `${unit?.name ?? 'this case'}${sel.absent ? '' : askedFor(sides, sel.uncaptured)}`;
  const first = sel.item && orderedShots(model, sel.item.id)[0];
  return {
    name,
    title: sel.absent ? 'Not implemented yet' : 'Not captured',
    text: `${model.revision.label} has no screenshot of ${name}.`,
    see: first && (
      <button type="button" className="btn ghost" onClick={() => sel.pickShot(first)}>
        See {labelOf(model.skins, first.skin)} · {labelOf(model.viewports, first.viewport)}
      </button>
    ),
  };
}

/** The frame for a state no case implements, or a case with no screenshot in the skin and viewport asked for. */
export function CaseMissing(props: Missing) {
  const [params] = useSearchParams();
  const { sides, at } = props.side;
  const { name, title, text, see } = missingOf(props);
  return (
    <Nothing caption={name} title={title} text={text}>
      <span className="sd-actions">
        {see}
        <Link className="btn ghost" to={toDesign(sides, 'review', params, at)}>
          See the design
        </Link>
      </span>
    </Nothing>
  );
}

/** The same where the screenshot would be in Compare with design, beside the design itself. */
export function CaseGap(props: Missing & { children?: ReactNode }) {
  const { title, text, see } = missingOf(props);
  return (
    <Nothing title={title} text={text}>
      {props.children}
      {see && <span className="sd-actions">{see}</span>}
    </Nothing>
  );
}

/** Why there is nothing to compare here; an Admin may still open it to choose the pair. */
function whyNot(side: CaseSide, sel: Selection, admin: boolean): string | undefined {
  const { sides } = side;
  if (sel.absent) return 'this state is not implemented yet';
  if (!sel.item || !sel.shot) return 'there is no screenshot here';
  if (!sides.pairing) return sides.failed ? 'the design could not be read' : 'the design is on its way';
  return admin || sides.pairing.refOf(sel.item.id) !== undefined ? undefined : 'this case is not in the design';
}

/** The end of the dock: the narrow layout's States, and Compare with design. */
export function CaseDockEnd({ side, sel }: { side: CaseSide; sel: Selection }) {
  const admin = useProjectRole() === 'admin';
  const [params, setParams] = useSearchParams();
  const reason = whyNot(side, sel, admin);
  const compare = () =>
    reason === undefined &&
    setParams(withChange(params, { case: sel.item?.id, shot: sel.shot?.id, [WITH_PARAM]: 'beside' }));
  return (
    <>
      <Sep />
      {side.group && (
        <button type="button" className="dock-btn dz-narrow" onClick={() => side.setSheet(!side.sheet)}>
          States
        </button>
      )}
      <button
        type="button"
        className="btn ghost sd-compare"
        aria-disabled={reason !== undefined}
        {...tip(reason ? `Compare with design: ${reason}` : 'Compare with design: beside, swipe or opacity')}
        onClick={compare}
      >
        <Icon name="board" />
        Compare with design
      </button>
    </>
  );
}
