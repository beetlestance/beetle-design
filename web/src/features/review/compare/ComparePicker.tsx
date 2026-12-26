/* Compare with, in the path after the version while comparing: "vs", then a picker like the version's,
   with a menu of the earlier revisions, newest first, then Stop comparing. */
import { MenuButton, type MenuEntry } from '../../../components/Menu.js';
import { Icon } from '../../../components/Icon.js';
import type { ReviewModel } from '../model.js';
import { useRevisionName } from '../revisions.js';
import { listRows } from '../VersionPicker.js';
import { notHere, useComparison, useEarlier } from './data.js';
import { isRevisionId, useCompareLink } from './link.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function useBeforeLabel(project: string, model: ReviewModel) {
  const link = useCompareLink();
  const earlier = useEarlier(project, model.revision.id);
  const compared = useComparison(project, link.before, model.revision.id);
  const before = link.before;
  const name = useRevisionName(project);
  const label = before ? name(before, compared.data?.before.label) : undefined;
  const bad = before !== undefined && (!isRevisionId(before) || notHere(compared.error));
  return { link, earlier, label, bad };
}

/** The earlier revisions, newest first, then Stop comparing. */
export function useCompareEntries(project: string, model: ReviewModel): MenuEntry[] {
  const { link, earlier } = useBeforeLabel(project, model);
  const name = useRevisionName(project);
  const pick = (id: string | undefined) => () => link.setBefore(id, model.revision.id);
  const entries: MenuEntry[] = earlier.earlier.map((r, i) => ({
    id: r.id,
    name: i === 0 ? `${name(r.id, r.label)} · previous` : name(r.id, r.label),
    status: day.format(new Date(r.createdAt)),
    hint: when.format(new Date(r.createdAt)),
    checked: r.id === link.before,
    onPick: pick(r.id),
  }));
  entries.push(...listRows(earlier.list.query, 'revisions'));
  if (link.before) entries.push('line', { id: ' stop', name: 'Stop comparing', onPick: pick(undefined) });
  return entries;
}

export function ComparePicker({ model, project }: { model: ReviewModel; project: string }) {
  const { label, bad } = useBeforeLabel(project, model);
  const entries = useCompareEntries(project, model);
  return (
    <>
      <span className="cmp-vs" aria-hidden="true">
        vs
      </span>
      <span className="cmp-picker">
        <MenuButton
          className={bad ? 'cmp-pick is-bad' : 'cmp-pick'}
          aria-label={`vs ${label ?? ''}: comparing, change or stop`}
          hover="Compare with: change or stop comparing"
          menu={{ heading: 'Compare with', entries }}
        >
          {bad && <span className="cmp-dot is-bad" aria-hidden="true" />}
          <span className="cmp-vs-label">{label}</span>
          <Icon name="down" />
        </MenuButton>
      </span>
    </>
  );
}
