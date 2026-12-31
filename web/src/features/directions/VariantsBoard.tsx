/* Today's design and the open variants side by side, or one of them alone, with what is asked before
   one is closed. An Admin picks here which variant a screen is taken from. */
import { onAScreen } from '@beetle-design/contracts';
import { useIsFetching } from '@tanstack/react-query';
import { useState } from 'react';
import { useProjectRole } from '../../app/account.js';
import type { People } from '../../app/people.js';
import { Banner } from '../../components/Banner.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { useKept } from '../design/kept.js';
import { useDesignReview } from '../design/reviewData.js';
import { isResolved, placedIn } from '../design/places.js';
import { versionLabel } from '../design/versions.js';
import { stateName } from '../design/model.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { ClosedDialog } from './ClosedDialog.js';
import { designsOf, firstDiffering } from './compared.js';
import { useDirectionWrites, type Direction } from './data.js';
import { movedOn } from './model.js';
import type { Picking } from './usePicks.js';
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
  picking: Picking;
  /** What a column says where it does not change the state. */
  sameAt: (direction: string) => ColumnProps['same'];
}

/** A design's comments on this screen that are not resolved. */
function useCountHere(common: Common, design: ReadyWorkspace['design'] | undefined, direction?: string) {
  const review = useDesignReview(common.today.project, direction).data;
  if (!design) return 0;
  return (review?.comments ?? [])
    .map((c) => placedIn(design, c))
    .filter((p) => p.lacks !== 'screen' && onAScreen(p.comment) && p.spot.screen === common.at.screen && !isResolved(p))
    .length;
}

const columnOf = ({ view, at, focus, kept, root }: Common, id: string) => ({
  id,
  at,
  kept,
  root,
  focus: view.focus === id ? focus : undefined,
  alone: view.alone,
  run: view.focus === id && view.run && !focus.reviewing.composing,
  playing: view.focus === id && view.run,
  notDrawn: view.focus === id ? focus.play?.notDrawn : undefined,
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

export interface Asking {
  onClose: (direction: Direction, from: Element) => void;
}

/** Whether this screen of the next version is taken from this variant. */
function Pick({ direction, common }: { direction: Direction; common: Common }) {
  const { picks, toggle } = common.picking;
  const { screen } = common.at;
  const picked = picks[screen] === direction.id;
  return (
    <button
      type="button"
      className={picked ? 'btn ghost is-picked' : 'btn ghost'}
      aria-pressed={picked}
      aria-label={picked ? 'Picked: press to unpick' : `Pick ${direction.name}`}
      {...(picked ? {} : tip('Pick for this screen'))}
      onClick={() => toggle(screen, direction.id)}
    >
      {picked && <Icon name="approve" />}
      {picked ? 'Picked' : 'Pick'}
    </button>
  );
}

/** What an Admin does with an open variant. It is closed from its own view. */
function Actions({ direction, common, asking }: { direction: Direction; common: Common; asking: Asking }) {
  const admin = useProjectRole() === 'admin';
  if (!admin || direction.state !== 'open') return null;
  return (
    <>
      {common.view.alone && (
        <button
          type="button"
          className="btn ghost"
          aria-label={`Close ${direction.name}`}
          onClick={(event) => asking.onClose(direction, event.currentTarget)}
        >
          Close
        </button>
      )}
      {direction.differs.includes(common.at.screen) && <Pick direction={direction} common={common} />}
    </>
  );
}

function DirectionColumn({ direction, common, asking }: { direction: Direction; common: Common; asking: Asking }) {
  const variant = useVariant(common.today, direction, common.people);
  const design = variant.workspace?.design;
  return (
    <VariantColumn
      {...columnOf(common, direction.id)}
      same={common.sameAt(direction.id)}
      name={direction.name}
      sentence={direction.sentence}
      variant={variant}
      count={useCountHere(common, design, direction.id)}
      editing={direction.editing[0]?.agent}
      actions={<Actions {...{ direction, common, asking }} />}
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
export function useDialogs({ today, view, people }: Pick<Common, 'today' | 'view' | 'people'>, closed: Direction[]) {
  const { project } = today;
  const admin = useProjectRole() === 'admin';
  const [closing, setClosing] = useState<{ direction: Direction; from: Element }>();
  const [listed, setListed] = useState(false);
  const asking: Asking = { onClose: (direction, from) => setClosing({ direction, from }) };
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
    </>
  );
  return { asking, dialogs, openClosed: () => setListed(true) };
}

/** The columns after today's design. A closed one is shown alone, though it is not among the open
    ones. */
export function columnsOf({ view }: Pick<Common, 'view'>) {
  if (!view.alone) return view.shown;
  if (view.closed && view.direction) return [view.direction];
  return view.open.filter((d) => d.id === view.focus);
}

/** Two across; four of a phone's; one alone, no taller than the window where it is upright. Zoomed,
    a column is as wide as its page is drawn (`page`, in pixels). */
export function gridOf({ view, at }: { view: VariantsView; at: Pick<Shown, 'viewport'> }, page: number | undefined) {
  const { width, height } = at.viewport;
  const zoomed = page !== undefined;
  const classes = ['vr-grid', height > width && 'is-tall', view.alone && 'is-one', zoomed && 'is-zoomed'];
  const style = { '--ratio': width / height, ...(zoomed ? { '--page': `${page}px` } : {}) };
  return { className: classes.filter(Boolean).join(' '), style: style as React.CSSProperties };
}

/** Where no variant changes the state on view, that, and the way to the first that one does. */
function Unchanged({ common }: { common: Common }) {
  const { view, today, at } = common;
  if (!view.unchanged) return null;
  const designs = designsOf(today.design, view.compared, view.open);
  const first = firstDiffering(view.compared, view.open, { screens: view.screens, designs, from: at.screen });
  const title = view.screens.find((s) => s.id === first?.screen)?.title;
  return (
    <p className="vr-none" role="status">
      No variant changes this state
      {first && (
        <button type="button" className="btn ghost" onClick={() => view.go(first.screen, first.state)}>
          Go to {title} · {stateName(first.state)}
        </button>
      )}
    </p>
  );
}

/** Under the pages: the variants not drawn because they do not change this state, and the closed
    ones. */
export function Foot(props: { common: Pick<Common, 'today' | 'view'>; closed: Direction[]; openClosed: () => void }) {
  const { common, closed, openClosed } = props;
  const { view, today } = common;
  const moved = view.same.some((d) => movedOn(d, today.version.id));
  return (
    <div className="vr-foot">
      {view.same.length > 0 && (
        <p className="vr-none">
          {moved ? 'Not changed here:' : 'Same here:'}
          {view.same.map((d) => (
            <button key={d.id} type="button" className="btn ghost" onClick={() => view.show(d.id)}>
              {d.name}
            </button>
          ))}
        </p>
      )}
      {closed.length > 0 && (
        <button type="button" className="btn ghost vr-closedbtn" onClick={openClosed}>
          Closed {closed.length}
        </button>
      )}
    </div>
  );
}

/** Said while any variant's files are read for the first time. */
export function Opening({ project }: { project: string }) {
  const reading = useIsFetching({
    queryKey: ['direction-files', project],
    predicate: (query) => query.state.data === undefined,
  });
  return reading > 0 && <Banner tone="info">Opening the variants</Banner>;
}

export function VariantsBoard(props: Omit<Common, 'kept'> & { closed: Direction[]; page: number | undefined }) {
  const { closed, page, ...rest } = props;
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
      <div {...gridOf(common, page)}>
        {(!view.alone || view.focus === TODAY) && <TodayColumn common={common} />}
        {columnsOf(common).map((direction) => (
          <DirectionColumn key={direction.id} {...{ direction, common, asking }} />
        ))}
        {/* Beside today's design, where the variants would be. */}
        {!view.alone && <Unchanged common={common} />}
      </div>
      {!view.alone && <Foot {...{ common, closed, openClosed }} />}
      {dialogs}
      {!view.closed && <Opening project={common.today.project} />}
    </>
  );
}
