/* "Use this variant": the whole variant made the design's next version, asked first, or why it
   cannot be. */
import { ApiError } from '../../app/api.js';
import { DialogList } from '../../components/DialogList.js';
import { useDirectionWrites, type Direction } from './data.js';
import { MakeDialog } from './MakeDialog.js';

/** How many are named before they are only counted. */
const MOST_NAMED = 4;

export interface Changes {
  /** The variant's titles, by what they are. */
  screens: string[];
  components: string[];
  pages: string[];
}

interface Props {
  project: string;
  /** As the person saw it. */
  direction: Direction;
  from: Element | null;
  changes: Changes;
  /** The open variants, this one among them. */
  open: number;
  /** The name the design's next version will have. */
  next: string;
  onMade: () => void;
  onClose: () => void;
}

const said = (names: string[], noun: string) =>
  names.length > MOST_NAMED ? `${names.length} ${noun}` : names.join(', ');

function Plan({ direction, changes, open, next }: Props) {
  const rows = [
    ['Screens', said(changes.screens, 'screens')],
    ['Components', said(changes.components, 'components')],
    ['Stylesheet', said(changes.pages, 'pages')],
  ].filter(([, names]) => names !== '');
  const others = open - 1;
  return (
    <>
      <p>
        {next} is the design with “{direction.name}” in it.
      </p>
      {rows.length > 0 && (
        <DialogList className="dr-others" label="Changes">
          {rows.map(([kind, names]) => (
            <li key={kind}>
              {kind}: {names}
            </li>
          ))}
        </DialogList>
      )}
      {others > 0 && (
        <p className="quiet">
          {others === 1 ? 'The other open variant closes.' : `The ${others} other open variants close.`}
        </p>
      )}
    </>
  );
}

function headingOf(error: ApiError | null, name: string, next: string) {
  if (!error) return `Make ${next} from “${name}”?`;
  return error.code === 'head_moved' ? 'The next version was not made' : `“${name}” cannot be the next version yet`;
}

export function UseDialog(props: Props) {
  const { project, direction, from, onMade, onClose, next } = props;
  const { use } = useDirectionWrites(project);
  const error = use.error instanceof ApiError ? use.error : null;
  const busy = use.isPending;
  // As PicksDialog does: with every variant closed, this view is gone before an onSuccess would run.
  const confirm = () =>
    !busy && void use.mutateAsync({ id: direction.id, head: direction.head.id }).then(onMade, () => undefined);
  return (
    <MakeDialog
      heading={headingOf(error, direction.name, next)}
      names={[direction.name]}
      ready
      onConfirm={confirm}
      {...{ error, busy, from, onClose }}
    >
      {!error && <Plan {...props} />}
    </MakeDialog>
  );
}
