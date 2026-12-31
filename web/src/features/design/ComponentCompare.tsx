/* A component, or a sheet of them, compared with an earlier version: drawn as each version draws it,
   at one scale, side by side or laid over each other, with its uses, comments, what looks different
   and Approve. */
import { useCallback, useMemo, useState } from 'react';
import type { Anchor, Measured } from '../../../frame/protocol.js';
import { Message } from '../../components/Message.js';
import { liveModes, shownMode, type LiveWay } from '../review/compare/modes.js';
import { boardName, inKinds, onBoardOf, useBoardChanges } from './boardLooks.js';
import { ChangedRegions } from './ChangedRegions.js';
import { approvalOf, choicesOf, lookedAt, marksOn, presses } from './ComponentReview.js';
import { ComponentPanel } from './ComponentPanel.js';
import { toComponent } from './componentSection.js';
import { writingIn } from './compareModes.js';
import { ComponentStage, type Fitted } from './ComponentStage.js';
import { stageOf, type Staged } from './componentBoard.js';
import { pageOf, type ComponentPage } from './componentSheets.js';
import { type ComponentIndex } from './componentUses.js';
import { useComponentIndex } from './useComponentIndex.js';
import { LiveOverlay, type OverlaySide } from './LiveOverlay.js';
import { contentOfAll } from './folders.js';
import type { Design } from './model.js';
import { PartApproving } from './partApproval.js';
import { PartShell, usePartZoom, type PartProps, type Ways } from './PartShell.js';
import type { BoardZoom } from './useBoardZoom.js';
import { useLooks, type Looks } from './useLooks.js';
import { useReviewing, type Reviewing } from './useReviewing.js';
import { useReviewView, type ReviewView } from './useReviewView.js';
import { useQueryChange, wayOf } from './view.js';
import { labelOfId } from './versions.js';

/** The page's components as a version draws them: `absent` where it has none of them, undefined
    while it is being read. */
export function useStagedPage(design: Design | undefined, now: Design, page: ComponentPage, profile: string) {
  const index = useComponentIndex(design ?? now, profile, design !== undefined);
  return useMemo((): Staged | 'absent' | undefined => {
    if (!design || !index) return undefined;
    const members = page.names.flatMap((name) => {
      const uses = Object.hasOwn(design.components, name) ? index.get(name) : undefined;
      return uses ? [{ name, uses }] : [];
    });
    if (members.length === 0) return 'absent';
    return stageOf(design, members, contentOfAll(design, profile) ?? {}, {
      sheet: page.sheet ? page.title : undefined,
    });
  }, [design, index, page, profile]);
}

type Drawn = ReturnType<typeof useStagedPage>;

interface Side {
  label: 'Before' | 'After';
  /** "v1". */
  version: string;
  staged: Drawn;
}

interface StageProps {
  props: PartProps;
  title: string;
  view: ReviewView;
  sides: [Side, Side];
  way: LiveWay;
  zoom: BoardZoom;
  looks: Looks;
  changes: ReturnType<typeof useBoardChanges>;
  reviewing: Reviewing;
  onElements: (elements: Anchor[]) => void;
  onScale: (percent: number) => void;
}

const nameOf = ({ label, version }: Side) => `${label} · ${version}`;

const foundBy = ({ items }: Looks) => {
  if (!items) return undefined;
  const n = items.length;
  return n > 0 ? <ChangedRegions count={n} /> : 'No visible difference';
};

const NO_MARKS = { pins: [], draft: undefined, boxes: [] };
const UNPRESSED = { onPick: () => undefined, onSelect: () => undefined, onElements: undefined };

/** The chosen change's element on one side's board; none where that side lacks it. */
const chosenOn = (staged: Staged, { changes }: StageProps) =>
  changes.selected?.anchor && onBoardOf(staged, changes.selected.anchor);

/** What one side's frame measured, told to the comparison as both sides name it. */
const reported = (side: Side, staged: Staged, { looks }: StageProps) => {
  const report = looks.report(side.label === 'Before' ? 'before' : 'after');
  return (elements: Measured[] | undefined, combo: string) => report(elements && inKinds(staged, elements), combo);
};

/** The side the chosen change is brought into view on: After, or Before where only it has it. */
function revealedOn(props: StageProps): Side['label'] {
  const [, after] = props.sides;
  return typeof after.staged === 'object' && chosenOn(after.staged, props) ? 'After' : 'Before';
}

type OneProps = StageProps & { side: Side };

/** A press places a comment on After; Before is only looked at. */
const takenBy = (staged: Staged, { side, reviewing, props, onElements }: OneProps) =>
  side.label === 'After'
    ? presses({ staged, reviewing, press: () => undefined, kind: 0, name: props.name, setElements: onElements })
    : UNPRESSED;

/** The comments' pins on After, and on both the chosen change. */
function marksFor(staged: Staged, props: OneProps) {
  const marks = props.side.label === 'After' ? marksOn(staged, props.reviewing, 0) : NO_MARKS;
  const box = chosenOn(staged, props);
  return { ...marks, boxes: box ? [box] : [] };
}

/** Before, out of sight while After is alone, has nothing to bring into view. */
function revealFor(props: OneProps) {
  const { label } = props.side;
  const unseen = label === 'Before' && props.way === 'alone';
  return revealedOn(props) === label && !unseen ? props.changes.reveal : undefined;
}

/** One side drawn. The comments are on the version shown: only After takes them. */
function OneSide(
  props: StageProps & { side: Side; most: Fitted | undefined; onFit: (label: Side['label'], own: Fitted) => void },
) {
  const { side, view, looks, zoom, most, onFit, onScale, title } = props;
  const { workspace, name } = props.props;
  const { staged, label } = side;
  const after = label === 'After';
  if (staged === undefined) return null;
  if (staged === 'absent')
    return (
      <div className="stage-note dz-absent">
        <Message small title={`${title} is not in ${side.version}`} />
      </div>
    );
  return (
    <ComponentStage
      {...{ workspace, staged, zoom, name }}
      {...takenBy(staged, props)}
      look={view.look}
      viewport={view.look.viewport}
      conditions={undefined}
      marks={marksFor(staged, props)}
      onScale={after ? onScale : () => undefined}
      compared={{
        what: nameOf(side),
        note: after ? foundBy(looks) : undefined,
        across: props.way === 'alone' ? 1 : 2,
        most,
        onFit: (own) => onFit(label, own),
        combo: looks.combo,
        onLook: reported(side, staged, props),
        reveal: revealFor(props),
      }}
    />
  );
}

function Beside(props: StageProps) {
  const { sides, way } = props;
  const [fits, setFits] = useState<Partial<Record<Side['label'], Fitted>>>({});
  const onFit = (label: Side['label'], own: Fitted) => setFits((was) => ({ ...was, [label]: own }));
  const known = Object.values(fits);
  const most =
    known.length > 0
      ? { fit: Math.min(...known.map((k) => k.fit)), tall: Math.max(...known.map((k) => k.tall)) }
      : undefined;
  return (
    <div className="dz-sides is-boards">
      {sides.map((side) => {
        // Before stays drawn out of sight while After is alone, for what differs to be measured.
        const unseen = way === 'alone' && side.label === 'Before';
        return (
          <div
            key={side.label}
            className={unseen ? 'dz-side dz-unseen' : 'dz-side'}
            aria-hidden={unseen || undefined}
            inert={unseen}
          >
            <OneSide {...props} side={side} most={most} onFit={onFit} />
          </div>
        );
      })}
    </div>
  );
}

const overlaid = (side: Side, staged: Staged, props: StageProps): OverlaySide => ({
  name: nameOf(side),
  design: staged.design,
  look: {
    screen: staged.screen,
    state: staged.state,
    profile: props.view.look.profile.id,
    skin: props.view.look.skin.id,
    fixture: staged.fixture,
  },
  anchor: chosenOn(staged, props),
  combo: props.looks.combo,
  onLook: reported(side, staged, props),
});

function Stage(props: StageProps) {
  const { sides, way, view, zoom, looks } = props;
  const [before, after] = sides;
  if (way !== 'swipe' && way !== 'diff') return <Beside {...props} />;
  if (typeof before.staged !== 'object' || typeof after.staged !== 'object') return <Beside {...props} />;
  return (
    <LiveOverlay
      key={way}
      way={way}
      before={overlaid(before, before.staged, props)}
      after={overlaid(after, after.staged, props)}
      viewport={view.look.viewport}
      zoom={zoom}
      note={foundBy(looks)}
    />
  );
}

/** The ways of comparing; one that lays the sides over each other needs both, and a page that does
    not scroll. */
function useWays(label: string, sides: [Side, Side], sheet: boolean): Ways {
  const [params] = useQueryChange();
  const lacks = sides.some((s) => s.staged === 'absent') ? 'one version lacks it' : '';
  const noOverlay = sheet ? 'a page of components is compared side by side' : lacks;
  const options = liveModes(
    {
      beside: `Before ${label} and After side by side`,
      alone: 'After only',
      swipe: `Before ${label} on the left of the handle, After on its right`,
      diff: `what differs between Before ${label} and After, in red`,
    },
    noOverlay,
  );
  return { options, way: shownMode(options, wayOf(params)) as LiveWay };
}

/** The page as both versions draw it. */
function useSides(
  { workspace, against }: PartProps,
  { before, page, profile }: { before: Design | undefined; page: ComponentPage; profile: string },
): [Side, Side] {
  const { design, answer } = workspace;
  const then = useStagedPage(before, design, page, profile);
  const now = useStagedPage(design, design, page, profile);
  return [
    { label: 'Before', version: labelOfId(answer.versions, against), staged: then },
    { label: 'After', version: labelOfId(answer.versions, design.versionId), staged: now },
  ];
}

function Shown(props: PartProps & { before: Design | undefined; index: ComponentIndex }) {
  const { workspace, screen, against, name, before, index } = props;
  const [, change] = useQueryChange();
  const view = useReviewView(workspace, screen, false);
  const { look } = view;
  const page = pageOf(workspace.design, name);
  const sides = useSides(props, { before, page, profile: look.profile.id });
  const ways = useWays(labelOfId(workspace.answer.versions, against), sides, !!page.sheet);
  const named = useCallback(
    (anchor: Anchor, gone: boolean) => boardName(gone ? before : workspace.design, anchor, look.profile.id),
    [before, workspace.design, look.profile.id],
  );
  const looks = useLooks(
    [page.key, workspace.design.versionId, against, look.skin.id, look.profile.id, look.viewport.id].join(),
    named,
  );
  const zoom = usePartZoom(`${page.key}/${look.viewport.width}`);
  const [percent, setPercent] = useState(100);
  const [elements, setElements] = useState<Anchor[]>([]);
  const staged = sides[1].staged;
  const drawn = typeof staged === 'object' ? staged : { kinds: [] };
  const first = Math.max(
    0,
    drawn.kinds.findIndex((k) => k.component === name),
  );
  const reviewing = writingIn(
    ways.way,
    useReviewing(workspace, lookedAt({ workspace, screen, name, page }, view, drawn, first)),
  );
  const title = page.title;
  const changes = useBoardChanges({
    ...{ before: sides[0].staged, after: staged, looks, name },
    combo: `${title}, ${look.skin.label} · ${look.viewport.label} ${look.viewport.width}`,
  });
  const panel = (
    <PartApproving workspace={workspace} {...approvalOf(workspace, page)}>
      <ComponentPanel {...{ workspace, page, name, index, reviewing, elements, changes }} byScreen />
    </PartApproving>
  );
  const stage = (
    <Stage
      {...{ props, title, view, sides, zoom, looks, changes, reviewing }}
      way={ways.way}
      onElements={setElements}
      onScale={setPercent}
    />
  );
  const said = `${title} ${page.sheet ? 'components' : 'component'}`;
  const choices = choicesOf(workspace, page, screen.id, (to) => change(toComponent(to)));
  return (
    <PartShell
      {...{ ...props, view, reviewing, zoom, percent, ways, stage, panel, said, choices }}
      long={!!page.sheet}
      onStep={changes.step}
    />
  );
}

export function ComponentCompare(props: PartProps & { before: Design | undefined }) {
  const [params] = useQueryChange();
  const { profiles } = props.workspace.design.file;
  const profile = profiles.find((p) => p.id === params.get('profile')) ?? profiles[0];
  const index = useComponentIndex(props.workspace.design, profile?.id ?? '');
  return index ? <Shown {...props} index={index} /> : null;
}
