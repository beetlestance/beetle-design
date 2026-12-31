/* A component or Stylesheet page in today's design and in the open variants that change it, side by
   side or one of them alone, laid out as variants of a screen are. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useProjectRole } from '../../app/account.js';
import type { People } from '../../app/people.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { Fitted } from '../design/ComponentStage.js';
import { useDesignReview } from '../design/reviewData.js';
import { pageOfComment } from '../design/stylesheet/comments.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import type { ReviewView } from '../design/useReviewView.js';
import { versionLabel } from '../design/versions.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Direction } from './data.js';
import { movedOn } from './model.js';
import { hasPart, type VariantPart } from './parts.js';
import { PartStage, type PartFocus, type PartStageProps } from './PartStage.js';
import type { Parts } from './useParts.js';
import { useVariant } from './useVariant.js';
import { TODAY, type VariantsView } from './useVariantsView.js';
import { ColumnFrame, Note, NotOpen, Same } from './VariantColumn.js';
import { columnsOf, Foot, gridOf, Opening, useDialogs, type Asking } from './VariantsBoard.js';

export interface PartBoardProps {
  today: ReadyWorkspace;
  view: VariantsView;
  part: VariantPart;
  parts: Parts;
  look: ReviewView['look'];
  zoom: BoardZoom;
  people: People | undefined;
  focus: PartFocus;
  closed: Direction[];
  /** Asked for by an Admin, with the button pressed. */
  onUse: (direction: Direction, from: Element) => void;
  /** The first thing elsewhere that one of the directions changes, and the way there. */
  elsewhere: (directions: readonly Direction[]) => { title: string; go: () => void } | undefined;
}

/** Each column's own Fit, and the smallest of them with the tallest drawing, for the part on view. */
function useFits(key: string): (id: string) => PartStageProps['shared'] {
  const [held, setHeld] = useState<{ key: string; fits: Record<string, Fitted> }>({ key, fits: {} });
  const known = held.key === key ? Object.values(held.fits) : [];
  const most =
    known.length > 0
      ? { fit: Math.min(...known.map((k) => k.fit)), tall: Math.max(...known.map((k) => k.tall)) }
      : undefined;
  return (id) => ({
    most,
    onFit: (own) => setHeld((was) => ({ key, fits: { ...(was.key === key ? was.fits : {}), [id]: own } })),
  });
}

/** A design's comments on this part that are not resolved. */
function useCountOn(props: PartBoardProps, design: ReadyWorkspace['design'] | undefined, direction?: string) {
  const review = useDesignReview(props.today.project, direction).data;
  const { ref, names } = props.part;
  if (!design) return 0;
  return (review?.comments ?? []).filter(
    (c) =>
      c.status !== 'resolved' &&
      (ref.kind === 'page' ? pageOfComment(design, c) === ref.name : names.includes(c.component ?? '')),
  ).length;
}

/** A sheet and a Stylesheet page are as long as they are, and scroll. */
export const isLong = ({ ref, sheet }: VariantPart) => ref.kind === 'page' || sheet;

interface BoxProps {
  props: PartBoardProps;
  id: string;
  name: string;
  workspace: ReadyWorkspace;
  base: PartStageProps['base'];
  shared: PartStageProps['shared'];
}

/** The part's box in a column. Beside others, a press on a single component opens its design
    alone. */
function Box({ props, id, name, ...drawn }: BoxProps) {
  const { view, part, look, zoom, focus, today } = props;
  const focused = view.focus === id;
  const writing = focused && focus.reviewing.writing.draft !== undefined;
  const long = isLong(part);
  const { width, height } = look.viewport;
  return (
    <div className={long ? 'vr-part is-long' : 'vr-part'} style={{ '--ratio': width / height } as CSSProperties}>
      <PartStage
        {...drawn}
        {...{ part, look, zoom }}
        today={today.design}
        focus={focused ? focus : undefined}
        takes={focused && (view.alone || writing)}
      />
      {!long && !view.alone && !writing && (
        <button
          type="button"
          className="vr-open"
          tabIndex={-1}
          aria-label={`Open ${name}`}
          {...tip(`Open ${name}`)}
          onClick={() => view.show(id)}
        />
      )}
    </div>
  );
}

const columnOf = ({ view }: PartBoardProps, id: string) => ({
  id,
  focused: view.focus === id,
  alone: view.alone,
  onFocus: () => view.onFocus(id),
  onAlone: () => view.show(id),
});

function TodayColumn({ props, shared }: { props: PartBoardProps; shared: PartStageProps['shared'] }) {
  const { today, part, parts } = props;
  const has = hasPart(today.design, part, parts.skin);
  const name = 'Today’s design';
  return (
    <ColumnFrame
      {...columnOf(props, TODAY)}
      name={name}
      mute={versionLabel(today.answer.versions, today.version)}
      sentence="What everyone sees now."
      count={useCountOn(props, today.design)}
      editing={today.answer.editing[0]?.agent}
      actions={null}
    >
      {has ? (
        <Box {...{ props, name, shared }} id={TODAY} workspace={today} base={undefined} />
      ) : (
        <Note>Not in today’s design</Note>
      )}
    </ColumnFrame>
  );
}

/** What an Admin does with an open variant: it is closed from its own view, and used whole. */
function Actions({ props, direction, asking }: ColumnOf) {
  const admin = useProjectRole() === 'admin';
  if (!admin || direction.state !== 'open') return null;
  return (
    <>
      {props.view.alone && (
        <button
          type="button"
          className="btn ghost"
          aria-label={`Close ${direction.name}`}
          onClick={(event) => asking.onClose(direction, event.currentTarget)}
        >
          Close
        </button>
      )}
      {props.parts.looks(direction, props.part) === 'differs' && (
        <button
          type="button"
          className="btn ghost"
          aria-label={`Use ${direction.name}`}
          {...tip('Use this variant: all of it becomes the next version')}
          onClick={(event) => props.onUse(direction, event.currentTarget)}
        >
          Use
        </button>
      )}
    </>
  );
}

/** Where the variant does not change the part: that, and the way to the first thing it does. */
function SameNote({ props, direction }: Pick<ColumnOf, 'props' | 'direction'>) {
  if (props.parts.looks(direction, props.part) !== 'same') return null;
  const first = props.elsewhere([direction]);
  return <Same moved={movedOn(direction, props.today.version.id)} onFirst={first?.go} />;
}

interface ColumnOf {
  props: PartBoardProps;
  direction: Direction;
  asking: Asking;
}

function DirectionColumn(column: ColumnOf & { shared: PartStageProps['shared'] }) {
  const { props, direction, shared } = column;
  const variant = useVariant(props.today, direction, props.people);
  const { workspace } = variant;
  const has = workspace !== undefined && hasPart(workspace.design, props.part, props.parts.skin);
  const base = props.parts.designs.get(direction.id)?.base;
  const { id, name, sentence } = direction;
  let drawn: ReactNode = <Note>Not in {name}</Note>;
  if (!workspace)
    drawn = (
      <div className="vr-part">
        <NotOpen {...variant} />
      </div>
    );
  else if (has) drawn = <Box {...{ props, id, name, workspace, base, shared }} />;
  return (
    <ColumnFrame
      {...columnOf(props, id)}
      {...{ name, sentence }}
      count={useCountOn(props, workspace?.design, id)}
      editing={direction.editing[0]?.agent}
      actions={<Actions {...column} />}
    >
      {workspace && <SameNote {...{ props, direction }} />}
      {drawn}
    </ColumnFrame>
  );
}

/** Where no variant changes the part, that, and the way to the first thing that one does. */
function Unchanged({ props }: { props: PartBoardProps }) {
  const { view, part } = props;
  if (!view.unchanged) return null;
  const first = props.elsewhere(view.open);
  return (
    <p className="vr-none" role="status">
      No variant changes this {part.ref.kind}
      {first && (
        <button type="button" className="btn ghost" onClick={first.go}>
          Go to {first.title}
        </button>
      )}
    </p>
  );
}

export function PartBoard(props: PartBoardProps) {
  const { today, view, look, closed, part, people } = props;
  const { asking, dialogs, openClosed } = useDialogs({ today, view, people }, closed);
  const fits = useFits(part.key);
  return (
    <>
      {view.alone && (
        <button type="button" className="btn ghost vr-back" onClick={view.all}>
          <Icon name="prev" />
          All variants
        </button>
      )}
      <div {...gridOf({ view, at: { viewport: look.viewport } }, undefined)}>
        {(!view.alone || view.focus === TODAY) && <TodayColumn props={props} shared={fits(TODAY)} />}
        {columnsOf({ view }).map((direction) => (
          <DirectionColumn key={direction.id} {...{ props, direction, asking }} shared={fits(direction.id)} />
        ))}
        {!view.alone && <Unchanged props={props} />}
      </div>
      {!view.alone && <Foot common={{ today, view }} {...{ closed, openClosed }} />}
      {dialogs}
      {!view.closed && <Opening project={today.project} />}
    </>
  );
}
