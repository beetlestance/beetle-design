/* The revision under review, in the path after the project: its short name, and a menu of the
   implementation's versions. Choosing one opens it; the last item compares the one on screen with
   the one before it. */
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { MenuButton, type MenuEntry } from '../../components/Menu.js';
import { useEarlier, useRevisionList } from './compare/data.js';
import { STOP, useCompareLink } from './compare/link.js';
import type { ReviewModel } from './model.js';
import { revisionRows, sourceOf, useRevisionName } from './revisions.js';
import { withChange } from './ScreenTabs.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' });
const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** A row that says the list is being read, or could not be, and the way to more of it. */
export function listRows(
  query: ReturnType<typeof useEarlier>['list']['query'],
  what: 'versions' | 'revisions',
): MenuEntry[] {
  const rows: MenuEntry[] = [];
  if (query.isPending) rows.push({ id: ' loading', name: `Loading ${what}`, off: '' });
  if (query.isError) rows.push({ id: ' failed', name: `The ${what} could not be loaded.`, off: '' });
  if (query.isError || query.hasNextPage)
    rows.push({
      id: ' more',
      name: query.isError ? 'Retry' : `More ${what}`,
      off: query.isFetching ? '' : undefined,
      stays: true,
      onPick: () => void (query.isError && !query.isFetchNextPageError ? query.refetch() : query.fetchNextPage()),
    });
  return rows;
}

/** The menu's rows, which the narrow layout's More menu shows beside its own. */
export function useImplementationEntries(model: ReviewModel, project: string): MenuEntry[] {
  const [params, setParams] = useSearchParams();
  const compare = useCompareLink();
  const { list, previous } = useEarlier(project, model.revision.id);
  const { query, revisions, total } = list;
  const name = useRevisionName(project);
  const open = (id: string, newest: boolean) => () => {
    if (id !== model.revision.id)
      setParams(withChange(params, { ...STOP, revision: newest ? undefined : id, finding: undefined }));
  };
  const entries: MenuEntry[] = revisionRows(revisions, total ?? 0).map((row, at) => ({
    id: row.revision.id,
    name: row.name,
    status: row.revision.cleared ? 'pictures cleared' : day.format(new Date(row.revision.createdAt)),
    hint: row.meta,
    checked: row.revision.id === model.revision.id,
    onPick: open(row.revision.id, at === 0),
  }));
  entries.push(...listRows(query, 'versions'));
  if (previous)
    entries.push('line', {
      id: ' compare',
      name: `Compare ${name(model.revision.id, model.revision.label)} with ${name(previous.id, previous.label)}`,
      onPick: () => compare.setBefore(previous.id, model.revision.id),
    });
  return entries;
}

export function VersionPicker({ model, project }: { model: ReviewModel; project: string }) {
  const { id, label, createdAt } = model.revision;
  const name = useRevisionName(project)(id, label);
  const design = useRevisionList(project).revisions.find((r) => r.id === id)?.design?.name;
  const built = design ? `. Built from design ${design}` : '';
  const said = `Implementation ${name}: ${sourceOf(label)}, ${when.format(new Date(createdAt))}${built}`;
  const entries = useImplementationEntries(model, project);
  return (
    <span className="cmp-picker rv-versions">
      <MenuButton
        className="cmp-pick"
        aria-label={`Version ${name}`}
        hover={said}
        menu={{ label: 'Implementation versions', entries }}
      >
        <span className="cmp-vs-label">{name}</span>
        <Icon name="down" />
      </MenuButton>
    </span>
  );
}
