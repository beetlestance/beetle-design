/* The side panel of Compare on variants: theme and content for every design drawn, then the
   screens and states of today's design and of every open variant, each screen saying how many
   variants change it and whether one is picked. Changed lists the states at least one variant
   changes, saying which, and the steps go through them. In Play with no flow running the list is
   Review's of interactions, of the one played. */
import { useSearchParams } from 'react-router-dom';
import { ScreenTree, type Folding } from '../../components/ScreenTree.js';
import {
  choiceIn,
  pickChoice,
  REASON_SHOWN,
  stepsThrough,
  type Choice,
  type TreeScreen,
  type TreeState,
} from '../../components/screenRows.js';
import { Message } from '../../components/Message.js';
import { useHeld } from '../design/componentSection.js';
import { CHOICES, GoneLine, Selects } from '../design/DesignRail.js';
import { flowSection, runningOf } from '../design/flowSection.js';
import { useInteractionList } from '../design/useInteractionList.js';
import type { Play } from '../design/usePlay.js';
import { stateName, type Design } from '../design/model.js';
import type { Reviewing } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { designsOf, looksOfVariant } from './compared.js';
import type { Direction } from './data.js';
import { useSeen } from './sameVariants.js';
import { changing, movedOn, statesOf, variantsSaid } from './model.js';
import type { VariantsView } from './useVariantsView.js';
import { moving } from '../../components/boardMoves.js';

interface Props {
  workspace: ReadyWorkspace;
  view: VariantsView;
  directions: Direction[];
  /** The focused variant's design, once read: a closed one is not among the open ones. */
  variant: Design | undefined;
  /** The one in focus, today's design included, once its files are read: what Play lists. */
  played: ReadyWorkspace | undefined;
  /** The state on view. */
  current: string | undefined;
  /** Play, while it is on: the flows of the design it plays are listed after Screens. */
  playing: Play | undefined;
  reviewing: Reviewing;
  /** The screens with a pick. */
  picked: readonly string[];
  choice: Choice;
  onChoice: (choice: Choice) => void;
}

/** A screen's states across today's design and every variant. */
const statesIn = ({ workspace, view, variant }: Props, screen: string) =>
  statesOf([...designsOf(workspace.design, view.compared, view.open), variant], screen);

/** The open variants that change a place, and whether one could not be compared. */
function changingAt({ view }: Props, screen: string, state: string | undefined) {
  const looks = view.open.map((d) => [d, looksOfVariant(view.compared, d, screen, state)] as const);
  return {
    differing: looks.filter(([, is]) => is === 'differs').map(([d]) => d),
    unread: looks.some(([, is]) => is === 'unread'),
  };
}

/** At a row's end: the one variant that changes it by name, several by their number. */
function changersSaid(differing: Direction[], unread: boolean): Pick<TreeState, 'note' | 'by'> {
  const [only] = differing;
  if (differing.length > 1) return { note: variantsSaid(differing.length) };
  return only ? { by: only.name } : { note: unread ? 'not compared' : undefined };
}

/** A screen's states, each saying which variants change it there. */
function rowsOf(props: Props, screen: string): TreeState[] {
  const { view, current } = props;
  return statesIn(props, screen).map((s) => {
    const { differing, unread } = changingAt(props, screen, s.id);
    return {
      key: s.id,
      title: stateName(s.id),
      current: screen === view.screen?.id && s.id === current,
      mark: differing.length > 0 ? REASON_SHOWN.changed.mark : undefined,
      ...changersSaid(differing, unread),
      facts: differing.length > 0 ? ['changed'] : [],
      unread,
      onPick: () => view.go(screen, s.id),
    };
  });
}

/** A screen's rows, and whether it is changed with none of its states. */
function changedRows(props: Props, screen: string) {
  const states = rowsOf(props, screen);
  const { view } = props;
  const whole = view.open.some((d) => view.compared.get(d.id)?.screens.get(screen)?.changed === true);
  return { states, own: whole && !states.some((s) => s.facts?.length) ? (['changed'] as const) : [] };
}

/** What Changed says while, and after, the variants are compared. */
function sinceOf({ compared, open }: VariantsView, today: string) {
  if (open.length === 0) return undefined;
  const all = open.map((d) => compared.get(d.id));
  return {
    label: 'today’s design',
    said: open.some((d) => movedOn(d, today))
      ? 'Changed by at least one variant'
      : 'Looks different from today’s design in at least one variant',
    settling: all.some((c) => !c || c.settling),
    unread: all.some((c) => c?.failed === true || [...(c?.screens.values() ?? [])].some((s) => s.unread.size > 0)),
  };
}

const after = (list: readonly { id: string }[], current: string) =>
  list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;

/** Screens, then the flows while there is Play and the design has any. */
function useSections(playing: Play | undefined, change: VariantsView['change']): Folding | undefined {
  const [params] = useSearchParams();
  const flows =
    playing &&
    flowSection(playing.design, {
      screens: [],
      choice: 'all',
      query: '',
      running: runningOf(playing),
      broken: new Map(),
      marks: new Map(),
      onPick: playing.pick,
    });
  if (!flows) return undefined;
  const open = params.get('list') === 'flows' ? 'flows' : 'screens';
  return { others: [flows.section], open, onOpen: (id) => change({ list: id }) };
}

/* The interactions' filter and search, kept by the one played while the panel is away. */
const choices = new Map<string, Choice>();
const searches = new Map<string, string>();

/** What the panel is given while Play lists interactions; undefined while the list is of states. */
function usePlayList({ workspace, played, playing }: Props) {
  const list = useInteractionList(played ?? workspace, played && playing);
  const of = played?.direction?.id ?? workspace.project;
  const [chosen, setChoice] = useHeld<Choice>(choices, of, 'all');
  const [query, onQuery] = useHeld(searches, of, '');
  if (!list) return undefined;
  const { screens, waiting } = list;
  const choice = choiceIn(screens, chosen, undefined);
  return {
    screens,
    waiting,
    of: workspace.project,
    choice,
    onChoice: (to: Choice) => pickChoice(screens, to, setChoice),
    // A variant is not approved, so only its comments can be filtered by.
    choices: played?.direction ? CHOICES.filter((c) => c === 'comment' || c === 'fixed') : CHOICES,
    since: undefined,
    steps: list.steps(choice, query),
    find: { query, onQuery, rows: [], first: undefined },
  };
}

export function VariantsRail(props: Props) {
  const { workspace, view, directions, reviewing, picked } = props;
  const { file } = workspace.design;
  const seen = useSeen(workspace.project, workspace.version.id);
  const same = (direction: Direction, screen: string) => seen(direction, screen)?.same === true;
  const screens = view.screens.map((screen): TreeScreen => {
    const open = screen.id === view.screen?.id;
    const variants = changing(directions, screen.id, same);
    return {
      id: screen.id,
      title: screen.title,
      open,
      tag: variants > 0 ? variantsSaid(variants) : undefined,
      picked: picked.includes(screen.id),
      onPick: () => {
        if (!open) view.go(screen.id);
      },
      ...changedRows(props, screen.id),
    };
  });
  const since = sinceOf(view, workspace.version.id);
  const choice = choiceIn(screens, props.choice, since);
  const { waiting, ...listed } = usePlayList(props) ?? {
    screens,
    since,
    choice,
    onChoice: props.onChoice,
    choices: ['changed'] as const,
    steps: stepsThrough(screens, choice, true),
    waiting: undefined,
  };
  const { steps } = listed;
  useReviewKeys({
    j: () => steps.onStep(1),
    k: () => steps.onStep(-1),
    s: () => view.change({ skin: after(file.skins, view.look.skin.id) }),
    v: moving(() => view.change({ vp: after(file.viewports, view.look.viewport.id) })),
  });
  const sections = useSections(props.playing, view.change);
  const gone = reviewing.gone.length;
  const goneOpen = reviewing.panel === 'gone';
  return (
    <ScreenTree
      {...listed}
      sections={sections}
      selects={<Selects workspace={workspace} />}
      foot={
        <>
          {waiting && (
            <Message small>
              <p role="status">{waiting}</p>
            </Message>
          )}
          {gone > 0 && (
            <GoneLine count={gone} open={goneOpen} onOpen={() => reviewing.setPanel(goneOpen ? 'comments' : 'gone')} />
          )}
        </>
      }
    />
  );
}
