/* Export comments (decision 021): choose open and reopened comments, preview the one Markdown
   report the installation makes of them, then copy it or download it. Nothing is posted anywhere
   and nothing in the review changes. */
import { useId, useRef, useState } from 'react';
import { copyText, saveFile } from '../../../app/files.js';
import { Dialog } from '../../../components/Dialog.js';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import type { ReviewModel } from '../model.js';
import { useRevisionName } from '../revisions.js';
import { unitsOf, useScreenGroups } from '../screens.js';
import { reportFileName, useExportList, useExportReport, type ExportItem, type ExportList } from './data.js';
import { ExportPick, type Names, type Picking } from './ExportPick.js';
import { ExportPreview, type View } from './ExportPreview.js';

export interface ExportDialogProps {
  project: string;
  model: ReviewModel;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}

type Note = 'copied' | 'downloaded' | 'copy-failed' | undefined;

/** The choice starts as the comments made on the revision on screen, once the list arrives. */
function usePicking(list: ExportList | undefined, onChange: () => void): Picking {
  const [chosen, setChosen] = useState<ReadonlySet<string>>();
  const [earlierOpen, setEarlierOpen] = useState(false);
  const shown = chosen ?? new Set(list?.current.map((item) => item.id));
  const change = (next: Set<string>) => {
    setChosen(next);
    onChange();
  };
  return {
    chosen: shown,
    toggle: (id, on) => {
      const next = new Set(shown);
      if (on) next.add(id);
      else next.delete(id);
      change(next);
    },
    setAll: (items: readonly ExportItem[], on) => {
      const next = new Set(shown);
      for (const item of items)
        if (on) next.add(item.id);
        else next.delete(item.id);
      change(next);
    },
    earlierOpen,
    setEarlierOpen,
  };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function NoteBox({
  note,
  n,
  fileName,
  onDownload,
}: {
  note: Note;
  n: number;
  fileName: string;
  onDownload: () => void;
}) {
  if (note === 'copied')
    return (
      <div className="ex-note" role="status">
        <span className="banner-dot is-ok" aria-hidden="true" />
        <p>{`Copied ${plural(n, 'comment')}. Paste them into the pull request or issue. Nothing in the review changed.`}</p>
      </div>
    );
  if (note === 'downloaded')
    return (
      <div className="ex-note" role="status">
        <span className="banner-dot is-ok" aria-hidden="true" />
        <p>{`Downloaded ${fileName}. Nothing in the review changed.`}</p>
      </div>
    );
  if (note === 'copy-failed')
    return (
      <div className="ex-note" role="alert">
        <span className="banner-dot is-fail" aria-hidden="true" />
        <p>
          Could not copy: the browser did not allow access to the clipboard. Download the report as a file instead, or
          select the text in the preview and copy it.
        </p>
        <button type="button" className="btn ghost" onClick={onDownload}>
          Download .md
        </button>
      </div>
    );
  return <div role="status" className="sr-only" />;
}

const chosenOf = (list: ExportList | undefined, chosen: ReadonlySet<string>) =>
  list ? [...list.current, ...list.earlier].filter((item) => chosen.has(item.id)) : [];

/** Why the report could not be made, once asking again has finished. */
const problemOf = (query: { isError: boolean; isFetching: boolean; error: Error | null }) =>
  query.isError && !query.isFetching ? query.error?.message : undefined;

/** What the dialog shows and does: the list, the choice, its report, and copy and download. */
function useExport(project: string, revision: string) {
  const [note, setNote] = useState<Note>();
  const listQuery = useExportList(project, revision);
  const list = listQuery.data;
  const picking = usePicking(list, () => setNote(undefined));
  const chosen = chosenOf(list, picking.chosen);
  const reportQuery = useExportReport(project, list?.revision.id ?? revision, list ? [...picking.chosen] : []);
  const ready = reportQuery.data && !reportQuery.isPlaceholderData && chosen.length > 0;
  const report = ready ? reportQuery.data : undefined;
  const fileName = list ? reportFileName(list.project.id, list.revision) : '';
  return {
    listQuery,
    list,
    picking,
    chosen,
    report,
    problem: problemOf(reportQuery),
    note,
    fileName,
    download: () => {
      if (!report) return;
      saveFile(new Blob([report.markdown], { type: 'text/markdown' }), fileName);
      setNote('downloaded');
    },
    copy: async () => {
      if (report) setNote((await copyText(report.markdown)) ? 'copied' : 'copy-failed');
    },
  };
}

type Flow = ReturnType<typeof useExport>;

/** The names the review uses: "v2" for a revision, "Inbox · default" for a case. */
function useNames(model: ReviewModel): Names {
  const version = useRevisionName(model.project.id);
  const units = unitsOf(useScreenGroups(model));
  return {
    version: (revision) => version(revision.id, revision.label),
    case: (id) => units.find((u) => u.item?.id === id)?.name ?? id,
  };
}

function PickPane({ flow, names }: { flow: Flow; names: Names }) {
  const { listQuery, list } = flow;
  return (
    <section className="ex-pick" aria-label="Comments to export">
      {list && <ExportPick list={list} picking={flow.picking} names={names} />}
      {listQuery.isPending && (
        <p role="status" className="ex-quiet">
          Reading the comments
        </p>
      )}
      {listQuery.isError && (
        <div role="alert" className="ex-empty">
          <b>Could not read the comments</b>
          <span>{listQuery.error.message}</span>
          <button type="button" className="btn ghost" onClick={() => void listQuery.refetch()}>
            Try again
          </button>
        </div>
      )}
    </section>
  );
}

function countLine({ list, chosen, report }: Flow): string {
  if (!list || (chosen.length > 0 && !report)) return 'Preparing';
  if (chosen.length === 0) return 'Nothing to export';
  const cases = new Set(chosen.map((item) => item.case)).size;
  return `${plural(chosen.length, 'comment')} in ${plural(cases, 'case')}`;
}

function Foot({ flow }: { flow: Flow }) {
  return (
    <div className="ex-foot">
      <span className="ex-dim">{countLine(flow)}</span>
      <button type="button" className="btn ghost" disabled={!flow.report} onClick={flow.download}>
        Download .md
      </button>
      <button type="button" className="btn" disabled={!flow.report} onClick={() => void flow.copy()}>
        {flow.note === 'copied' ? 'Copied' : 'Copy Markdown'}
      </button>
    </div>
  );
}

export function ExportDialog({ project, model, onClose, returnFocus }: ExportDialogProps) {
  const titleId = useId();
  const close = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>('markdown');
  const flow = useExport(project, model.revision.id);
  const names = useNames(model);
  const { list } = flow;
  return (
    <Dialog
      labelledBy={titleId}
      wide
      className="ex"
      canClose
      onClose={onClose}
      initialFocus={close}
      returnFocus={returnFocus}
    >
      <div className="ex-top">
        <div>
          <h2 id={titleId}>Export comments</h2>
          <p className="ex-sub">{list ? `${list.project.name} · revision ${names.version(list.revision)}` : project}</p>
        </div>
        <button
          ref={close}
          type="button"
          className="icon-btn panel-x"
          aria-label="Close"
          onClick={onClose}
          {...tip('Close (Escape)')}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="ex-body">
        <PickPane flow={flow} names={names} />
        <ExportPreview
          view={view}
          onView={setView}
          list={list}
          chosen={flow.chosen.length}
          report={flow.report}
          problem={flow.problem}
        />
      </div>
      <NoteBox note={flow.note} n={flow.chosen.length} fileName={flow.fileName} onDownload={flow.download} />
      <Foot flow={flow} />
    </Dialog>
  );
}
