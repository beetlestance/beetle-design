/* The path's screen picker, and what Review adds in a project that also has a design: a frame for
   what has no screenshot or was not captured, and the way into Compare with design. */
import { Link, useSearchParams } from 'react-router-dom';
import { useRevisionName } from './revisions.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Message } from '../../components/Message.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { useSides, type Sides } from '../sides/context.js';
import { toDesign, WITH_PARAM, type CasePlace } from '../sides/links.js';
import { Nothing } from '../sides/Nothing.js';
import type { Group } from '../sides/pairing.js';
import { ScreenMenu } from '../sides/ScreenMenu.js';
import type { ReviewModel } from './model.js';
import { useOpenUnit } from './screens.js';
import { withChange } from './ScreenTabs.js';
import { labelOf, orderedShots } from './selection.js';
import type { Selection } from './useSelection.js';

/** The place on view; undefined while the project has one side or its pairs are on their way. */
export function useCaseSide(model: ReviewModel, sel: Selection) {
  const sides = useSides();
  const open = useOpenUnit(model, sel);
  const key = sel.absent?.key ?? sel.item?.id;
  const at: CasePlace | undefined = key === undefined ? undefined : { key, shot: sel.shot, wanted: sel.uncaptured };
  if (!sides.both) return undefined;
  return { sides, at, key, groups: sides.pairing?.groups, open };
}

export type CaseSide = NonNullable<ReturnType<typeof useCaseSide>>;

/** The path's screen picker. */
export function CaseScreens(props: { model: ReviewModel; sel: Selection; groups: Group[]; onMatrix: () => void }) {
  const { model, sel, groups, onMatrix } = props;
  const open = useOpenUnit(model, sel);
  const key = sel.absent?.key ?? sel.item?.id;
  return (
    <ScreenMenu
      screens={groups.map((g) => ({
        id: g.id,
        title: g.title,
        absent: g.units.some((u) => u.item) ? undefined : 'no screenshot',
      }))}
      current={groups.find((g) => g.units.some((u) => u.key === key))?.id}
      label="Screens"
      onPick={(id) => {
        const units = groups.find((g) => g.id === id)?.units ?? [];
        const unit = units.find((u) => u.item) ?? units[0];
        if (unit) open(unit);
      }}
      onAll={onMatrix}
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

const useVersionName = ({ project, revision }: ReviewModel) => useRevisionName(project.id)(revision.id, revision.label);

/** What has no screenshot, in words, and the way to one the case does have. */
function missingOf({ side, sel, model }: Missing, version: string) {
  const { sides, at } = side;
  const unit = at && sides.pairing?.unitOf(at.key);
  const name = `${unit?.name ?? 'this case'}${sel.absent ? '' : askedFor(sides, sel.uncaptured)}`;
  const first = sel.item && orderedShots(model, sel.item.id)[0];
  const seeClass = sel.absent ? 'btn' : 'btn ghost';
  return {
    name,
    title: sel.absent ? 'No screenshot' : 'Not captured',
    text: `${version} has no screenshot of ${name}.`,
    see: first && (
      <button type="button" className={seeClass} onClick={() => sel.pickShot(first)}>
        See {labelOf(model.skins, first.skin)} · {labelOf(model.viewports, first.viewport)}
      </button>
    ),
  };
}

/** In the page's place: a state no case shows, or a case with no screenshot in the skin and viewport asked for. */
export function CaseMissing(props: Missing) {
  const [params] = useSearchParams();
  const { sides, at } = props.side;
  const version = useVersionName(props.model);
  const { title, text, see } = missingOf(props, version);
  return (
    <div className="stage-note">
      <Message
        art="empty"
        title={title}
        actions={
          <>
            {see}
            <Link className={see ? 'btn ghost' : 'btn'} to={toDesign(sides, 'review', params, at)}>
              See the design
            </Link>
          </>
        }
      >
        <p>{text}</p>
      </Message>
    </div>
  );
}

/** The same where the screenshot would be in Compare with design, beside the design itself. */
export function CaseGap(props: Missing) {
  const version = useVersionName(props.model);
  const { title, text, see } = missingOf(props, version);
  return (
    <Nothing title={title} text={text}>
      {see && <span className="sd-actions">{see}</span>}
    </Nothing>
  );
}

/** Why there is nothing to compare here. */
export function whyNot(side: CaseSide, sel: Selection): string | undefined {
  const { sides } = side;
  if (sel.absent) return 'this state has no screenshot';
  if (!sel.item || !sel.shot) return 'there is no screenshot here';
  if (!sides.pairing) return sides.failed ? 'the design could not be read' : 'the design is on its way';
  return sides.pairing.refOf(sel.item.id) !== undefined
    ? undefined
    : `no state of the design is named “${sel.item.id}”`;
}

/** Compare with design: the dock's icon before the ways of comparing, pressed while comparing.
    Off, it says why this case cannot be. */
export function CompareWithDesign(props: { side: CaseSide; sel: Selection; on: boolean }) {
  const { side, sel, on } = props;
  const [params, setParams] = useSearchParams();
  const reason = on ? undefined : whyNot(side, sel);
  const toggle = () => {
    if (on) return setParams(withChange(params, { [WITH_PARAM]: undefined }));
    if (reason !== undefined) return;
    setParams(withChange(params, { case: sel.item?.id, shot: sel.shot?.id, [WITH_PARAM]: 'beside' }));
  };
  const why = reason ? `Compare: ${reason}` : 'Compare';
  return (
    <button
      type="button"
      className="icon-btn dock-compare"
      aria-label={on ? 'Stop comparing' : 'Compare with design'}
      aria-pressed={on}
      aria-disabled={reason !== undefined}
      {...tip(on ? 'Stop comparing (Escape)' : why)}
      onClick={toggle}
    >
      <Icon name="board" />
      <ShortLabel text="Compare" />
    </button>
  );
}
