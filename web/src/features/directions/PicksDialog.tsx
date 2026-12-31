/* "Make the next version" from picks: what it will do, or why the picks cannot be put together. The
   installation is asked first, without changing anything. */
import { ApiError } from '../../app/api.js';
import { DialogList } from '../../components/DialogList.js';
import { usePicksPreview, useDirectionWrites, type PicksRequest } from './data.js';
import { listed, MakeDialog, namedIn } from './MakeDialog.js';

/** What was on view when the person asked. */
export interface Asked {
  request: PicksRequest;
  /** Where focus goes back to. */
  from: Element | null;
}

interface Props {
  project: string;
  asked: Asked;
  /** The open variants' names by id: all of them are closed. */
  variants: ReadonlyMap<string, string>;
  titleOf: (screen: string) => string;
  /** The name the design's next version will have. */
  next: string;
  onMade: () => void;
  onClose: () => void;
}

function headingOf(error: ApiError | null, count: number, next: string) {
  if (!error) return `Make ${next} from ${count === 1 ? '1 pick' : `${count} picks`}?`;
  if (error.code === 'picks_conflict') return 'These picks cannot be put together';
  if (error.code === 'head_moved') return 'The next version was not made';
  const names = namedIn(error);
  const what = names.length === 1 ? `“${names[0]}”` : 'These picks';
  return `${what} cannot be the next version yet`;
}

type Also = NonNullable<ReturnType<typeof usePicksPreview>['data']>['also'];

function Plan(props: Props & { also: Also }) {
  const { asked, variants, titleOf, also } = props;
  return (
    <>
      <DialogList className="dr-others" label="Picks">
        {Object.entries(asked.request.picks).map(([screen, id]) => (
          <li key={screen}>
            {titleOf(screen)} from {variants.get(id as string)}
          </li>
        ))}
      </DialogList>
      {also.map(({ direction, files, screens }) => (
        <p key={direction}>
          {variants.get(direction)} also changes {listed.format(files)}, which changes{' '}
          {listed.format(screens.map(titleOf))} too.
        </p>
      ))}
      <p className="quiet">
        {variants.size === 1 ? 'The variant is closed.' : `The ${variants.size} variants are closed.`}
      </p>
    </>
  );
}

/** The dry run, then the making of it: what either refused, and whether it can be confirmed. */
function useMakingIt({ project, asked, onMade }: Props) {
  const preview = usePicksPreview(project, asked.request);
  const { make } = useDirectionWrites(project);
  const failed = make.error ?? preview.error;
  const error = failed instanceof ApiError ? failed : null;
  const busy = make.isPending;
  const plan = error ? undefined : preview.data;
  // Not the call's own onSuccess: with every variant closed, this view is gone before it would run.
  // A refusal is read from `make.error`.
  const confirm = () => !busy && plan && void make.mutateAsync(asked.request).then(onMade, () => undefined);
  return { error, busy, plan, confirm };
}

export function PicksDialog(props: Props) {
  const { asked, onClose } = props;
  const { error, busy, plan, confirm } = useMakingIt(props);
  return (
    <MakeDialog
      heading={headingOf(error, Object.keys(asked.request.picks).length, props.next)}
      ready={plan !== undefined}
      from={asked.from}
      onConfirm={confirm}
      {...{ error, busy, onClose }}
    >
      {plan && <Plan {...props} also={plan.also} />}
      {!error && !plan && <p role="status">Checking the picks…</p>}
    </MakeDialog>
  );
}
