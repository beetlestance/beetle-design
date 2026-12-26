/* The side panel of the Directions screen: theme and content for every design drawn, then the
   screens and states they are drawn at, and the closed directions. */
import { ListChoice } from '../../components/PanelChoice.js';
import { ScreenTree, type TreeScreen } from '../../components/ScreenTree.js';
import { stateName, type Design, type StateDef } from '../design/model.js';
import { useSheet } from '../design/useSheet.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { DirectionsView } from './useDirectionsView.js';

interface Props {
  view: DirectionsView;
  design: Design;
  /** The states of the screen on view. */
  states: StateDef[];
  closed: number;
  onClosed: () => void;
  admin: boolean;
  open: boolean;
  onClose: () => void;
}

const after = (list: readonly { id: string }[], current: string) =>
  list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;

function Foot({ closed, onClosed, admin }: Pick<Props, 'closed' | 'onClosed' | 'admin'>) {
  if (closed === 0 && admin) return null;
  return (
    <div className="st-foot is-end dr-foot">
      {closed > 0 && (
        <button type="button" className="btn ghost" aria-label={`Closed directions, ${closed}`} onClick={onClosed}>
          Closed {closed}
        </button>
      )}
      {!admin && <span className="dr-admins">Admins choose</span>}
    </div>
  );
}

export function DirectionsRail(props: Props) {
  const { view, design, states, closed, onClosed, open, onClose } = props;
  const { skin, profile } = view.look;
  const sheet = useSheet(open, onClose);
  useReviewKeys({
    j: () => view.step(1),
    k: () => view.step(-1),
    s: () => view.change({ skin: after(design.file.skins, skin.id) }),
    v: () => view.change({ vp: after(design.file.viewports, view.look.viewport.id) }),
  });
  const current = states.find((s) => s.id === view.state) ?? states[0];
  const screens = view.screens.map((screen): TreeScreen => ({
    id: screen.id,
    title: screen.title,
    open: screen.id === view.screen.id,
    onPick: () => {
      if (screen.id !== view.screen.id) view.go(screen.id);
      onClose();
    },
    states: states.map((s) => ({
      key: s.id,
      title: stateName(s.id),
      current: s.id === current?.id,
      onPick: () => {
        view.change({ state: s.id, comment: undefined });
        onClose();
      },
    })),
  }));
  return (
    <ScreenTree
      sheetRef={sheet}
      screens={screens}
      selects={
        <>
          {design.file.skins.length > 1 && (
            <ListChoice
              label="Theme"
              icon="skins"
              value={skin.id}
              choices={design.file.skins}
              onPick={(id) => view.change({ skin: id })}
            />
          )}
          <ListChoice
            label="Content"
            icon="lines"
            value={profile.id}
            choices={design.file.profiles}
            onPick={(id) => view.change({ profile: id })}
          />
        </>
      }
      foot={
        <Foot
          {...props}
          closed={closed}
          onClosed={() => {
            onClose();
            onClosed();
          }}
        />
      }
      open={open}
      onClose={onClose}
    />
  );
}
