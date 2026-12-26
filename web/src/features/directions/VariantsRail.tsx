/* The side panel of Compare on variants: theme and content for every design drawn, then the
   screens and states of today's design and of every open variant, each screen saying how many
   variants change it and whether one is picked. Changed lists the states at least one variant looks
   different at, saying which, and the steps go through them. */
import { ScreenTree, type TreeScreen, type TreeState } from '../../components/ScreenTree.js';
import { GoneLine, Selects } from '../design/DesignRail.js';
import { stateName, type Design, type StateDef } from '../design/model.js';
import type { Reviewing } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { designsOf, looksOfVariant } from './compared.js';
import type { Direction } from './data.js';
import { useSeen } from './sameVariants.js';
import { changing, statesOf, variantsSaid } from './model.js';
import type { VariantsView } from './useVariantsView.js';

interface Props {
  workspace: ReadyWorkspace;
  view: VariantsView;
  directions: Direction[];
  /** The focused variant's design, once read: a closed one is not among the open ones. */
  variant: Design | undefined;
  /** The state on view. */
  current: string | undefined;
  reviewing: Reviewing;
  /** The screens with a pick. */
  picked: readonly string[];
  /** Changed is chosen. */
  changed: boolean;
  onChanged: (changed: boolean) => void;
}

interface Place {
  screen: VariantsView['screens'][number];
  /** A screen only an unread variant has is one place, without a state. */
  state: StateDef | undefined;
}

/** A screen's states across today's design and every variant. */
const statesIn = ({ workspace, view, variant }: Props, screen: string) =>
  statesOf([...designsOf(workspace.design, view.compared, view.open), variant], screen);

/** The open variants that look different at a place, and whether one could not be compared. */
function changingAt({ view }: Props, screen: string, state: string | undefined) {
  const looks = view.open.map((d) => [d, looksOfVariant(view.compared, d, screen, state)] as const);
  return {
    differing: looks.filter(([, is]) => is === 'differs').map(([d]) => d),
    unread: looks.some(([, is]) => is === 'unread'),
  };
}

/** Whether a place is listed under Changed. */
function listed(props: Props, { screen, state }: Place) {
  const { differing, unread } = changingAt(props, screen.id, state?.id);
  return differing.length > 0 || unread;
}

/** Every state of every screen, in order: where previous and next go. Under Changed, only those
    listed there. */
function useSteps(props: Props) {
  const { view, current, changed } = props;
  const places = view.screens.flatMap((screen): Place[] => {
    const states = statesIn(props, screen.id);
    return states.length ? states.map((state) => ({ screen, state })) : [{ screen, state: undefined }];
  });
  const at = places.findIndex(
    (p) => p.screen.id === view.screen?.id && (p.state === undefined || p.state.id === current),
  );
  const under = (p: Place) => !changed || listed(props, p);
  const walked = places.filter(under);
  // From the place on view, round to it again.
  const others = [...places.slice(at + 1), ...places.slice(0, Math.max(0, at))].filter(under);
  const to = (by: 1 | -1) => (by > 0 ? others[0] : others.at(-1));
  const named = (by: 1 | -1) => {
    const found = to(by);
    if (!found) return undefined;
    const { screen, state } = found;
    return state ? `${screen.title} · ${stateName(state.id)}` : screen.title;
  };
  const onStep = (by: 1 | -1) => {
    const found = to(by);
    if (found) view.go(found.screen.id, found.state?.id);
  };
  const index = at < 0 ? -1 : walked.indexOf(places[at] as Place);
  return { at: index, total: walked.length, previous: named(-1), next: named(1), onStep };
}

/** A screen's states, each saying which variants look different there. */
function rowsOf(props: Props, screen: string): TreeState[] {
  const { view, current } = props;
  return statesIn(props, screen).map((s) => {
    const { differing, unread } = changingAt(props, screen, s.id);
    const [only] = differing;
    const said = differing.length === 1 ? only?.name : variantsSaid(differing.length);
    return {
      key: s.id,
      title: stateName(s.id),
      current: screen === view.screen?.id && s.id === current,
      note: differing.length > 0 ? said : unread ? 'not compared' : undefined,
      changed: differing.length > 0,
      unread,
      onPick: () => view.go(screen, s.id),
    };
  });
}

/** A screen's rows, and whether it is one Changed lists. */
function changedRows(props: Props, screen: string) {
  const states = rowsOf(props, screen);
  const { view } = props;
  const whole = view.open.some((d) => view.compared.get(d.id)?.screens.get(screen)?.changed === true);
  return { states, changed: whole || states.some((s) => s.changed) };
}

/** What Changed says while, and after, the variants are compared. */
function sinceOf({ compared, open }: VariantsView) {
  if (open.length === 0) return undefined;
  const all = open.map((d) => compared.get(d.id));
  return {
    label: 'today’s design',
    said: 'Looks different from today’s design in at least one variant',
    settling: all.some((c) => !c || c.settling),
    unread: all.some((c) => c?.failed === true || [...(c?.screens.values() ?? [])].some((s) => s.unread.size > 0)),
  };
}

const after = (list: readonly { id: string }[], current: string) =>
  list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;

export function VariantsRail(props: Props) {
  const { workspace, view, directions, reviewing, picked } = props;
  const { file } = workspace.design;
  const steps = useSteps(props);
  useReviewKeys({
    j: () => steps.onStep(1),
    k: () => steps.onStep(-1),
    s: () => view.change({ skin: after(file.skins, view.look.skin.id) }),
    v: () => view.change({ vp: after(file.viewports, view.look.viewport.id) }),
  });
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
  const gone = reviewing.gone.length;
  const goneOpen = reviewing.panel === 'gone';
  return (
    <ScreenTree
      screens={screens}
      selects={<Selects workspace={workspace} />}
      foot={
        gone > 0 && (
          <GoneLine count={gone} open={goneOpen} onOpen={() => reviewing.setPanel(goneOpen ? 'comments' : 'gone')} />
        )
      }
      steps={steps}
      since={sinceOf(view)}
      changed={props.changed}
      onChanged={props.onChanged}
    />
  );
}
