/* A component, or a sheet of them, compared with an earlier version: drawn as each version draws it,
   at one scale, side by side or laid over each other, with its uses, comments and Approve. */
import { useMemo, useState } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { Message } from '../../components/Message.js';
import { liveModes, shownMode, type LiveWay } from '../review/compare/modes.js';
import { ChangedRegions } from './ChangedRegions.js';
import { approvalOf, choicesOf, lookedAt, marksOn, presses } from './ComponentReview.js';
import { ComponentPanel } from './ComponentPanel.js';
import { toComponent } from './componentSection.js';
import { ComponentStage } from './ComponentStage.js';
import { stageOf, type Staged } from './componentBoard.js';
import { pageOf, type ComponentPage } from './componentSheets.js';
import { useComponentIndex, type ComponentIndex } from './componentUses.js';
import { LiveOverlay, type OverlaySide } from './LiveOverlay.js';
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
function useStagedPage(design: Design | undefined, now: Design, page: ComponentPage, profile: string) {
  const index = useComponentIndex(design ?? now, profile, design !== undefined);
  return useMemo((): Staged | 'absent' | undefined => {
    if (!design || !index) return undefined;
    const members = page.names.flatMap((name) => {
      const uses = Object.hasOwn(design.components, name) ? index.get(name) : undefined;
      return uses ? [{ name, uses }] : [];
    });
    if (members.length === 0) return 'absent';
    return stageOf(design, members, design.fixtures[profile] ?? {}, { sheet: page.sheet ? page.title : undefined });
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

/** One side drawn. The comments are on the version shown: only After takes them. */
function OneSide(
  props: StageProps & { side: Side; most: number | undefined; onFit: (label: Side['label'], fit: number) => void },
) {
  const { side, view, looks, zoom, reviewing, most, onFit, onScale, title } = props;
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
  const taking = after
    ? presses({ staged, reviewing, press: () => undefined, kind: 0, name, setElements: props.onElements })
    : UNPRESSED;
  return (
    <ComponentStage
      {...{ workspace, staged, zoom, name }}
      {...taking}
      look={view.look}
      viewport={view.look.viewport}
      conditions={undefined}
      marks={after ? marksOn(staged, reviewing, 0) : NO_MARKS}
      onScale={after ? onScale : () => undefined}
      compared={{
        what: nameOf(side),
        note: after ? foundBy(looks) : undefined,
        across: props.way === 'alone' ? 1 : 2,
        most,
        onFit: (fit) => onFit(label, fit),
        combo: looks.combo,
        onLook: looks.report(after ? 'after' : 'before'),
      }}
    />
  );
}

function Beside(props: StageProps) {
  const { sides, way } = props;
  const [fits, setFits] = useState<Partial<Record<Side['label'], number>>>({});
  const onFit = (label: Side['label'], fit: number) =>
    setFits((was) => (was[label] === fit ? was : { ...was, [label]: fit }));
  const known = Object.values(fits);
  const most = known.length > 0 ? Math.min(...known) : undefined;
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

const overlaid = (side: Side, staged: Staged, { view, looks }: StageProps): OverlaySide => ({
  name: nameOf(side),
  design: staged.design,
  look: {
    screen: staged.screen,
    state: staged.state,
    profile: view.look.profile.id,
    skin: view.look.skin.id,
    fixture: staged.fixture,
  },
  combo: looks.combo,
  onLook: looks.report(side.label === 'Before' ? 'before' : 'after'),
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
      diff: `what differs between Before ${label} and After, on black`,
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
  const looks = useLooks(
    [page.key, workspace.design.versionId, against, look.skin.id, look.profile.id, look.viewport.id].join(),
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
  const reviewing = useReviewing(workspace, lookedAt({ workspace, screen, name, page }, view, drawn, first));
  const title = page.title;
  const panel = (
    <PartApproving workspace={workspace} {...approvalOf(workspace, page)}>
      <ComponentPanel {...{ workspace, page, name, index, reviewing, elements }} byScreen />
    </PartApproving>
  );
  const stage = (
    <Stage
      {...{ props, title, view, sides, zoom, looks, reviewing }}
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
