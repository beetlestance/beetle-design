/* Today's design and the open variants side by side, or one of them alone, with what is asked before
   one is closed or made the next version. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectRole } from '../../app/account.js';
import type { People } from '../../app/people.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { Icon } from '../../components/Icon.js';
import { useKept } from '../design/kept.js';
import { useDesignReview } from '../design/reviewData.js';
import { isResolved, placedIn } from '../design/places.js';
import { carried, screenPath } from '../design/view.js';
import { versionLabel } from '../design/versions.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { ClosedDialog } from './ClosedDialog.js';
import { useDirectionWrites, type Direction } from './data.js';
import { nextName } from './model.js';
import { UseDialog, type Asked } from './UseDialog.js';
import { useVariant } from './useVariant.js';
import { TODAY, type VariantsView } from './useVariantsView.js';
import { VariantColumn, type ColumnProps, type Focused, type Shown } from './VariantColumn.js';

/** What the columns share. */
interface Common {
  today: ReadyWorkspace;
  view: VariantsView;
  at: Shown;
  people: People | undefined;
  focus: Focused;
  kept: ColumnProps['kept'];
  root: Element | null;
}

/** A design's comments on this screen that are not resolved. */
function useCountHere(common: Common, design: ReadyWorkspace['design'] | undefined, direction?: string) {
  const review = useDesignReview(common.today.project, direction).data;
  if (!design) return 0;
  return (review?.comments ?? [])
    .map((c) => placedIn(design, c))
    .filter((p) => p.lacks !== 'screen' && p.spot.screen === common.at.screen && !isResolved(p)).length;
}

const columnOf = ({ view, at, focus, kept, root }: Common, id: string) => ({
  id,
  at,
  kept,
  root,
  focus: view.focus === id ? focus : undefined,
  alone: view.alone,
  run: view.focus === id && view.run,
  onFocus: () => view.onFocus(id),
  onAlone: () => view.show(id),
});

function TodayColumn({ common }: { common: Common }) {
  const { today } = common;
  const variant = useVariant(today);
  return (
    <VariantColumn
      {...columnOf(common, TODAY)}
      name="Today’s design"
      mute={versionLabel(today.answer.versions, today.version)}
      sentence="What everyone sees now."
      variant={variant}
      count={useCountHere(common, today.design)}
      editing={today.answer.editing[0]?.agent}
      actions={null}
    />
  );
}

interface Asking {
  onUse: (direction: Direction, head: string, from: Element) => void;
  onClose: (direction: Direction, from: Element) => void;
}

/** What an Admin does with an open variant. It is closed from its own view. */
function Actions(props: Asking & { direction: Direction; head: string | undefined; alone: boolean }) {
  const { direction, head, alone, onUse, onClose } = props;
  const admin = useProjectRole() === 'admin';
  if (!admin || direction.state !== 'open') return null;
  return (
    <>
      {alone && (
        <button
          type="button"
          className="btn ghost"
          aria-label={`Close ${direction.name}`}
          onClick={(event) => onClose(direction, event.currentTarget)}
        >
          Close
        </button>
      )}
      <button
        type="button"
        className="btn ghost"
        aria-label={`Make next version: ${direction.name}`}
        disabled={head === undefined}
        onClick={(event) => head !== undefined && onUse(direction, head, event.currentTarget)}
      >
        Make next version
      </button>
    </>
  );
}

function DirectionColumn({ direction, common, asking }: { direction: Direction; common: Common; asking: Asking }) {
  const variant = useVariant(common.today, direction, common.people);
  const design = variant.workspace?.design;
  return (
    <VariantColumn
      {...columnOf(common, direction.id)}
      name={direction.name}
      sentence={direction.sentence}
      variant={variant}
      count={useCountHere(common, design, direction.id)}
      editing={direction.editing[0]?.agent}
      actions={<Actions {...asking} direction={direction} head={design?.versionId} alone={common.view.alone} />}
    />
  );
}

function CloseDialog(props: { project: string; direction: Direction; from: Element; onDone: () => void }) {
  const { project, direction, from, onDone } = props;
  const { close } = useDirectionWrites(project);
  return (
    <ConfirmDialog
      title={`Close “${direction.name}”?`}
      confirm="Close variant"
      busyLabel="Closing…"
      busy={close.isPending}
      problem={close.error?.message}
      onCancel={onDone}
      onConfirm={() => close.mutate(direction.id, { onSuccess: onDone })}
      returnFocus={() => (from instanceof HTMLElement && from.isConnected ? from : null)}
    >
      <p>It stops being offered and can only be read. A closed variant is not reopened.</p>
    </ConfirmDialog>
  );
}

/** The dialogs over the board, and what opens them. */
function useDialogs({ today, view, people }: Common, closed: Direction[]) {
  const { project, answer } = today;
  const navigate = useNavigate();
  const admin = useProjectRole() === 'admin';
  const [asked, setAsked] = useState<Asked>();
  const [closing, setClosing] = useState<{ direction: Direction; from: Element }>();
  const [listed, setListed] = useState(false);
  const asking: Asking = {
    onUse: (direction, head, from) => setAsked({ direction, head, from }),
    onClose: (direction, from) => setClosing({ direction, from }),
  };
  const used = () => {
    const kept = carried(view.params, { version: undefined, state: view.params.get('state') ?? undefined });
    void navigate(screenPath(project, view.screen?.id ?? today.design.file.entry) + kept);
  };
  const dialogs = (
    <>
      {listed && (
        <ClosedDialog
          project={project}
          closed={closed}
          people={people}
          admin={admin}
          onShow={(direction) => {
            setListed(false);
            view.show(direction.id);
          }}
          onClose={() => setListed(false)}
        />
      )}
      {closing && <CloseDialog project={project} {...closing} onDone={() => setClosing(undefined)} />}
      {asked && (
        <UseDialog
          project={project}
          asked={asked}
          others={view.open.filter((d) => d.id !== asked.direction.id)}
          next={nextName(answer.versions)}
          onClose={() => setAsked(undefined)}
          onUsed={used}
        />
      )}
    </>
  );
  return { asking, dialogs, openClosed: () => setListed(true) };
}

/** The columns after today's design. A closed one is shown alone, though it is not among the open
    ones. */
function columnsOf({ view }: Common) {
  if (!view.alone) return view.shown;
  if (view.closed && view.direction) return [view.direction];
  return view.open.filter((d) => d.id === view.focus);
}

/** Two across; four of a phone's; one alone, no taller than the window where it is upright. */
function gridOf({ view, at }: Common) {
  const { width, height } = at.viewport;
  const classes = ['vr-grid', height > width && 'is-tall', view.alone && 'is-one'];
  return { className: classes.filter(Boolean).join(' '), style: { '--ratio': width / height } as React.CSSProperties };
}

export function VariantsBoard(props: Omit<Common, 'kept'> & { closed: Direction[] }) {
  const { closed, ...rest } = props;
  const kept = useKept(4);
  const common = { ...rest, kept };
  const { view } = common;
  const { asking, dialogs, openClosed } = useDialogs(common, closed);
  return (
    <>
      {view.alone && (
        <button type="button" className="btn ghost vr-back" onClick={view.all}>
          <Icon name="prev" />
          All variants
        </button>
      )}
      <div {...gridOf(common)}>
        {(!view.alone || view.focus === TODAY) && <TodayColumn common={common} />}
        {columnsOf(common).map((direction) => (
          <DirectionColumn key={direction.id} {...{ direction, common, asking }} />
        ))}
      </div>
      {!view.alone && view.shown.length === 0 && <p className="vr-none">None of the variants change this screen.</p>}
      {!view.alone && closed.length > 0 && (
        <button type="button" className="btn ghost vr-closedbtn" onClick={openClosed}>
          Closed {closed.length}
        </button>
      )}
      {dialogs}
    </>
  );
}
