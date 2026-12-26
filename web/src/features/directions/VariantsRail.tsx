/* The side panel of Compare on variants: theme and content for every design drawn, then the
   screens and states, each screen saying how many variants change it and whether one is picked. */
import { ScreenTree, type TreeScreen } from '../../components/ScreenTree.js';
import { GoneLine, Selects } from '../design/DesignRail.js';
import { stateName, type Design, type StateDef } from '../design/model.js';
import type { Reviewing } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { Direction } from './data.js';
import { changing, statesOf, variantsSaid } from './model.js';
import type { VariantsView } from './useVariantsView.js';

interface Props {
  workspace: ReadyWorkspace;
  view: VariantsView;
  directions: Direction[];
  /** The focused variant's design, once read: it may have states and screens today's has not. */
  variant: Design | undefined;
  /** The state on view. */
  current: string | undefined;
  reviewing: Reviewing;
  /** The screens with a pick. */
  picked: readonly string[];
}

interface Place {
  screen: VariantsView['screens'][number];
  /** A screen only an unread variant has is one place, without a state. */
  state: StateDef | undefined;
}

/** Every state of every screen, in order: where previous and next go. */
function useSteps({ workspace, view, variant, current }: Props) {
  const designs = [workspace.design, variant];
  const places = view.screens.flatMap((screen): Place[] => {
    const states = statesOf(designs, screen.id);
    return states.length ? states.map((state) => ({ screen, state })) : [{ screen, state: undefined }];
  });
  const at = places.findIndex(
    (p) => p.screen.id === view.screen?.id && (p.state === undefined || p.state.id === current),
  );
  const to = (by: number) => places[(at + by + places.length) % places.length] as Place;
  const named = (by: number) => {
    const { screen, state } = to(by);
    return state ? `${screen.title} · ${stateName(state.id)}` : screen.title;
  };
  const onStep = (by: 1 | -1) => view.go(to(by).screen.id, to(by).state?.id);
  return { at, total: places.length, previous: named(-1), next: named(1), onStep };
}

const after = (list: readonly { id: string }[], current: string) =>
  list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;

export function VariantsRail(props: Props) {
  const { workspace, view, directions, variant, current, reviewing, picked } = props;
  const { file } = workspace.design;
  const steps = useSteps(props);
  useReviewKeys({
    j: () => steps.onStep(1),
    k: () => steps.onStep(-1),
    s: () => view.change({ skin: after(file.skins, view.look.skin.id) }),
    v: () => view.change({ vp: after(file.viewports, view.look.viewport.id) }),
  });
  const screens = view.screens.map((screen): TreeScreen => {
    const open = screen.id === view.screen?.id;
    const variants = changing(directions, screen.id);
    return {
      id: screen.id,
      title: screen.title,
      open,
      tag: variants > 0 ? variantsSaid(variants) : undefined,
      picked: picked.includes(screen.id),
      onPick: () => {
        if (!open) view.go(screen.id);
      },
      states: open
        ? statesOf([workspace.design, variant], screen.id).map((s) => ({
            key: s.id,
            title: stateName(s.id),
            current: s.id === current,
            onPick: () => view.go(screen.id, s.id),
          }))
        : [],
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
    />
  );
}
