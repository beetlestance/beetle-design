import { useId, useRef, type ReactNode, type RefObject } from 'react';
import { DialogList } from '../../components/DialogList.js';
import type { ImportResponse } from '@beetle-design/contracts';
import { Dialog } from '../../components/Dialog.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { notScreenshots } from './upload/sniff.js';
import { isCurrent, type ImportDialog as Model, type ImportDialogState } from './upload/useImportDialog.js';

type Form = Extract<ImportDialogState, { step: 'form' }>;

/** 73.4 MB: decimal units, as a file manager shows a file. */
export function fileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  const units = ['kB', 'MB', 'GB'];
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value.toLocaleString('en', { maximumFractionDigits: 1 })} ${units[unit] as string}`;
}

function FileLine({ file }: { file: File }) {
  return (
    <p className="im-file">
      <Icon name="file" />
      <b>{file.name}</b>
      <span className="quiet">{fileSize(file.size)}</span>
    </p>
  );
}

function Head({ titleId, title, close, disabled }: HeadProps) {
  return (
    <div className="sheet-head">
      <h2 id={titleId}>{title}</h2>
      <button
        type="button"
        className="icon-btn sheet-close"
        aria-label="Close"
        disabled={disabled}
        {...tip('Close (Escape)')}
        onClick={close}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

interface HeadProps {
  titleId: string;
  title: string;
  close: () => void;
  disabled?: boolean;
}

/** The refusal for an archive that is neither kind, with its file names set as code. */
function RefusedSentence({ message }: { message: string }) {
  if (message !== notScreenshots) return <>{message}</>;
  return (
    <>
      This archive is not a Beetle Design bundle or Playwright output: it has no <code>manifest.json</code>, no{' '}
      <code>report.json</code> and no <code>*-snapshots</code> folders.
    </>
  );
}

interface FieldProps {
  id: string;
  label: string;
  help: string;
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}

function Field(props: FieldProps) {
  return (
    <div className="im-field">
      <label htmlFor={props.id}>{props.label}</label>
      <input
        ref={props.inputRef}
        readOnly={props.readOnly}
        id={props.id}
        className="im-input"
        type="text"
        spellCheck={false}
        autoComplete="off"
        value={props.value}
        aria-describedby={`${props.id}-help`}
        onChange={(event) => props.onChange(event.target.value)}
      />
      <p className="quiet" id={`${props.id}-help`}>
        {props.help}
      </p>
    </div>
  );
}

const plural = (n: number, one: string) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;

/** What the check found: the counts, then the adapter's notes. */
function Preview({ result }: { result: ImportResponse }) {
  const { cases, shots, boards } = result.bundle;
  const counts = [plural(cases, 'case'), plural(shots, 'shot'), plural(boards, 'board')];
  return (
    <div className="im-result">
      <p className="im-sum">Checked: {counts.join(' · ')}</p>
      {result.notes.length > 0 && (
        <DialogList className="im-notes" label="Notes">
          {result.notes.map((note, n) => (
            <li key={n}>{note}</li>
          ))}
        </DialogList>
      )}
    </div>
  );
}

const clock = (at: Date) => at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

interface BodyProps {
  model: Model;
  titleId: string;
  /** Where focus starts: the project field, or Close on a refusal. */
  focus: { field: RefObject<HTMLInputElement | null>; close: RefObject<HTMLButtonElement | null> };
}

function FormBody({ form, model, focus }: { form: Form } & Omit<BodyProps, 'titleId'>) {
  const ids = { project: useId(), revision: useId() };
  const current = isCurrent(form);
  const set = (change: Partial<Form['fields']>) => model.edit({ ...form.fields, ...change });
  const primary = current ? (form.working === 'importing' ? 'Importing' : 'Import') : 'Check';
  return (
    <>
      <div className="im-fields">
        <Field
          readOnly={form.working === 'importing'}
          id={ids.project}
          label="Project"
          help="Letters, digits, dots, colons, dashes and underscores."
          value={form.fields.project}
          onChange={(project) => set({ project })}
          inputRef={focus.field}
        />
        <Field
          readOnly={form.working === 'importing'}
          id={ids.revision}
          label="Revision"
          help="The time of the import, in UTC. Use your commit or build label if you have one."
          value={form.fields.revision}
          onChange={(revision) => set({ revision })}
        />
      </div>
      <div role="status" className="im-status">
        {current && <Preview result={form.checked.result} />}
        {form.working === 'checking' && <p className="quiet">Sending {form.file.name} and checking it.</p>}
      </div>
      {form.problem && (
        <p className="up-problem im-problem" role="alert">
          {form.problem}
        </p>
      )}
      {current ? (
        <p className="quiet im-under">
          Checked at <time dateTime={form.checked.at.toISOString()}>{clock(form.checked.at)}</time>; importing does not
          send the file again.
        </p>
      ) : (
        !form.problem && <p className="quiet im-under">Nothing is published until you import.</p>
      )}
      <div className="im-foot">
        <button type="button" className="btn ghost" disabled={form.working === 'importing'} onClick={model.close}>
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          disabled={form.working !== undefined}
          onClick={() => void (current ? model.publish() : model.check())}
        >
          {form.working === 'checking' ? 'Checking' : primary}
        </button>
      </div>
    </>
  );
}

function Body({ state, model, titleId, focus }: { state: ImportDialogState } & BodyProps): ReactNode {
  if (state.step === 'refused')
    return (
      <>
        <Head titleId={titleId} title="Cannot import this archive" close={model.close} />
        <FileLine file={state.file} />
        <p className="im-refused" role="alert">
          <span>
            <RefusedSentence message={state.message} />
          </span>
        </p>
        <div className="im-foot">
          <button ref={focus.close} type="button" className="btn" onClick={model.close}>
            Close
          </button>
        </div>
      </>
    );
  return (
    <>
      <Head
        titleId={titleId}
        title="Import Playwright output"
        close={model.close}
        disabled={state.working === 'importing'}
      />
      <FileLine file={state.file} />
      <FormBody form={state} model={model} focus={focus} />
    </>
  );
}

/** Upload screenshots' second step for Playwright output, and its refusal for anything else.
    Escape or × closes it (not while importing); focus goes back to `returnFocus`. */
export function ImportDialog({ model, returnFocus }: { model: Model; returnFocus: () => HTMLElement | null }) {
  const titleId = useId();
  const field = useRef<HTMLInputElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const state = model.state;
  if (!state) return null;
  const importing = state.step === 'form' && state.working === 'importing';
  return (
    <Dialog
      labelledBy={titleId}
      className="import-dialog"
      wide
      canClose={!importing}
      onClose={model.close}
      initialFocus={state.step === 'refused' ? close : field}
      returnFocus={returnFocus}
    >
      <Body state={state} model={model} titleId={titleId} focus={{ field, close }} />
    </Dialog>
  );
}
