/* Compare with, in the path after the version while comparing: "vs v1", and a menu of the earlier
   revisions, newest first, then Stop comparing. A menu button: Enter, Space or ↓ open it on the
   first item, ↑ ↓ Home End move, Escape closes it back on the button. */
import { useId } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { usePopup } from '../../../components/usePopup.js';
import { Icon } from '../../../components/Icon.js';
import type { ReviewModel } from '../model.js';
import { useRevisionName } from '../revisions.js';
import { notHere, useComparison, useEarlier } from './data.js';
import { isRevisionId, useCompareLink } from './link.js';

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

export function ComparePicker({ model, project }: { model: ReviewModel; project: string }) {
  const { link, earlier, label, bad } = useBeforeLabel(project, model);
  const popup = usePopup();
  const menuId = useId();
  return (
    <span className="cmp-picker">
      <button
        ref={popup.button}
        type="button"
        className={['cmp-pick', 'is-on', bad && 'is-bad'].filter(Boolean).join(' ')}
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-controls={popup.open ? menuId : undefined}
        aria-label={`vs ${label ?? ''}: comparing, change or stop`}
        {...tip('Compare with: change or stop comparing')}
        onClick={() => popup.setOpen(!popup.open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          popup.setOpen(true);
        }}
      >
        {bad && <span className="cmp-dot is-bad" aria-hidden="true" />}
        <span className="cmp-vs">vs</span> <span className="cmp-vs-label">{label}</span>
        <Icon name="down" />
      </button>
      {popup.open && (
        <Menu
          id={menuId}
          project={project}
          earlier={earlier}
          before={link.before}
          popup={popup}
          onPick={(id) => link.setBefore(id, model.revision.id)}
        />
      )}
    </span>
  );
}

interface MenuProps {
  id: string;
  project: string;
  earlier: ReturnType<typeof useEarlier>;
  before: string | undefined;
  popup: ReturnType<typeof usePopup>;
  onPick: (id: string | undefined) => void;
}

function Menu({ id, ...choices }: MenuProps) {
  const { popup } = choices;
  return (
    <div
      id={id}
      ref={popup.menu}
      className="cmp-menu"
      role="menu"
      tabIndex={-1}
      aria-label="Compare with"
      onKeyDown={popup.onKeyDown}
    >
      <CompareChoices {...choices} />
    </div>
  );
}

/** The menu's content: the earlier revisions, newest first, then Stop comparing. The narrow
    layout's More menu shows it in place of its own items. */
export function CompareChoices({ project, earlier, before, popup, onPick }: Omit<MenuProps, 'id'>) {
  const { query } = earlier.list;
  const name = useRevisionName(project);
  const pick = (to: string | undefined) => () => {
    onPick(to);
    popup.close();
  };
  return (
    <>
      <p className="cmp-menu-head" aria-hidden="true">
        Compare with
      </p>
      {earlier.earlier.map((r, i) => (
        <button key={r.id} type="button" role="menuitemradio" aria-checked={r.id === before} onClick={pick(r.id)}>
          <span className="cmp-menu-id">{name(r.id, r.label)}</span>
          <span className="dim">{when.format(new Date(r.createdAt))}</span>
          {i === 0 && <span className="dim">previous</span>}
        </button>
      ))}
      {query.isPending && <p className="cmp-menu-note">Loading revisions</p>}
      {query.isError && <p className="cmp-menu-note">The revisions could not be loaded.</p>}
      {(query.isError || query.hasNextPage) && (
        <button
          type="button"
          role="menuitem"
          disabled={query.isFetching}
          onClick={() => void (query.isError ? query.refetch() : query.fetchNextPage())}
        >
          {query.isError ? 'Retry' : 'More revisions'}
        </button>
      )}
      {before && (
        <>
          <span className="cmp-menu-sep" role="separator" />
          <button type="button" role="menuitem" onClick={pick(undefined)}>
            Stop comparing
          </button>
        </>
      )}
    </>
  );
}
