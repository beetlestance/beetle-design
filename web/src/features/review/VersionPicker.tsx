/* The revision under review, in the path after the project: its short name, and a menu of the
   implementation's versions. Choosing one opens it; the last item compares the one on screen with
   the one before it. A menu button like Compare with. */
import { useId } from 'react';
import { useSearchParams } from 'react-router-dom';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { usePopup } from '../../components/usePopup.js';
import { useEarlier, useRevisionList } from './compare/data.js';
import { STOP, useCompareLink } from './compare/link.js';
import type { ReviewModel } from './model.js';
import { revisionRows, sourceOf, useRevisionName } from './revisions.js';
import { withChange } from './ScreenTabs.js';

/** The menu's content, which the narrow layout's More menu shows among its own items. */
export function VersionChoices(props: { model: ReviewModel; project: string; onDone: () => void }) {
  const { model, project, onDone } = props;
  const [params, setParams] = useSearchParams();
  const compare = useCompareLink();
  const { list, previous } = useEarlier(project, model.revision.id);
  const { query, revisions, total } = list;
  const rows = revisionRows(revisions, total ?? 0);
  const name = useRevisionName(project);
  const open = (id: string, newest: boolean) => () => {
    onDone();
    if (id !== model.revision.id)
      setParams(withChange(params, { ...STOP, revision: newest ? undefined : id, finding: undefined }));
  };
  return (
    <>
      <p className="dz-menu-head" aria-hidden="true">
        Implementation versions
      </p>
      {rows.map((row, at) => (
        <button
          key={row.revision.id}
          type="button"
          role="menuitemradio"
          aria-checked={row.revision.id === model.revision.id}
          className="dz-vrow rv-vrow"
          onClick={open(row.revision.id, at === 0)}
        >
          <b>{row.name}</b>
          <span className="dz-vmeta">{row.meta}</span>
        </button>
      ))}
      {query.isPending && <p className="cmp-menu-note">Loading versions</p>}
      {query.isError && <p className="cmp-menu-note">The versions could not be loaded.</p>}
      {(query.isError || query.hasNextPage) && (
        <button
          type="button"
          role="menuitem"
          className="dz-vact"
          disabled={query.isFetching}
          onClick={() => void (query.isError ? query.refetch() : query.fetchNextPage())}
        >
          {query.isError ? 'Retry' : 'More versions'}
        </button>
      )}
      {previous && (
        <>
          <div className="more-sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="dz-vact"
            onClick={() => {
              onDone();
              compare.setBefore(previous.id, model.revision.id);
            }}
          >
            Compare {name(model.revision.id, model.revision.label)} with {name(previous.id, previous.label)}
          </button>
        </>
      )}
    </>
  );
}

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function VersionPicker({ model, project }: { model: ReviewModel; project: string }) {
  const popup = usePopup();
  const menuId = useId();
  const { id, label, createdAt } = model.revision;
  const name = useRevisionName(project)(id, label);
  const design = useRevisionList(project).revisions.find((r) => r.id === id)?.design?.name;
  const built = design ? `. Built from design ${design}` : '';
  const said = `Implementation ${name}: ${sourceOf(label)}, ${when.format(new Date(createdAt))}${built}`;
  return (
    <span className="cmp-picker rv-versions">
      <button
        ref={popup.button}
        type="button"
        className="cmp-pick"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-controls={popup.open ? menuId : undefined}
        aria-label={`Version ${name}`}
        {...tip(said)}
        onClick={() => popup.setOpen(!popup.open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          popup.setOpen(true);
        }}
      >
        <span className="cmp-vs-label">{name}</span>
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          id={menuId}
          ref={popup.menu}
          className="cmp-menu"
          role="menu"
          tabIndex={-1}
          aria-label="Implementation versions"
          onKeyDown={popup.onKeyDown}
        >
          <VersionChoices model={model} project={project} onDone={popup.close} />
        </div>
      )}
    </span>
  );
}
