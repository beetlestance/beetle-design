/* The Playwright import dialog's state: the fields, Check (a kept dry run), then Import (the kept
   check published by id). The fields stay editable after Check, but a change needs a new Check
   before Import. A refusal keeps the dialog open with its sentence. */
import { useCallback, useRef, useState } from 'react';
import type { ImportResponse } from '@beetle-design/contracts';
import { ApiError, unconfirmedWrite } from '../../../app/api.js';
import { fieldProblem, importLabel, projectIdFrom } from './sniff.js';
import { checkPlaywright, publishStaged, type ImportFields } from './staged.js';

export interface Checked {
  fields: ImportFields;
  result: ImportResponse;
  at: Date;
}

export type ImportDialogState =
  | { step: 'refused'; file: File; message: string }
  | {
      step: 'form';
      file: File;
      fields: ImportFields;
      working?: 'checking' | 'importing' | undefined;
      checked?: Checked | undefined;
      problem?: string | undefined;
    };

type Form = Extract<ImportDialogState, { step: 'form' }>;

/** Whether the check still describes the fields: a changed field needs a new Check. */
export const isCurrent = (form: Form): form is Form & { checked: Checked } =>
  form.checked !== undefined &&
  form.checked.fields.project === form.fields.project &&
  form.checked.fields.revision === form.fields.revision;

/** A new project is made by its import, so one that "is not there" belongs to another organisation. */
const ELSEWHERE = 'This project is not in this organisation. Open the organisation it is in and import again.';

function messageOf(error: unknown) {
  if (!(error instanceof ApiError)) return 'The import stopped for an unexpected reason; try again.';
  return error.code === 'project_not_found' ? ELSEWHERE : error.message;
}

/** A used or expired check (410) and an unknown one (404) both need a new Check. */
const needsNewCheck = (error: unknown) => error instanceof ApiError && (error.status === 410 || error.status === 404);

function publishProblem(error: unknown) {
  if (
    unconfirmedWrite(error) ||
    (error instanceof ApiError && (error.code === 'staged_import_not_found' || error.status === 410))
  )
    return 'Publication is unconfirmed. Check uploads and the project revision before starting another import.';
  return messageOf(error);
}

async function stage(form: Form, organisation: string | undefined, signal: AbortSignal) {
  const sent = { ...form.fields, ...(organisation ? { organisation } : {}) };
  const result = await checkPlaywright(form.file, sent, signal);
  if (!result.staged) throw new ApiError('bad_response', 'No staged import was returned. Check the archive again.');
  return result;
}

const clock = () => new Date();

/** `follow` takes over once the installation has the upload: Home's upload row and status line.
    A new project goes into `organisation`. */
export function useImportDialog(follow: (name: string, uploadId: string) => void, organisation?: string, now = clock) {
  const [state, setState] = useState<ImportDialogState | null>(null);
  const publishing = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const form = state?.step === 'form' ? state : undefined;
  const update = useCallback((change: Partial<Form>) => {
    setState((current) => (current?.step === 'form' ? { ...current, ...change } : current));
  }, []);

  const open = useCallback(
    (file: File) =>
      setState({ step: 'form', file, fields: { project: projectIdFrom(file.name), revision: importLabel(now()) } }),
    [now],
  );
  const refuse = useCallback((file: File, message: string) => setState({ step: 'refused', file, message }), []);
  const close = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setState(null);
  }, []);
  const edit = useCallback((fields: ImportFields) => update({ fields, problem: '' }), [update]);

  const check = useCallback(async () => {
    if (!form || form.working || abort.current || publishing.current) return;
    const problem = fieldProblem(form.fields);
    if (problem) return update({ problem });
    const controller = new AbortController();
    abort.current = controller;
    update({ working: 'checking', problem: '' });
    try {
      const result = await stage(form, organisation, controller.signal);
      if (!controller.signal.aborted)
        update({ working: undefined, checked: { fields: form.fields, result, at: now() } });
    } catch (error) {
      if (!controller.signal.aborted) update({ working: undefined, problem: messageOf(error) });
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  }, [form, update, now, organisation]);

  const publish = useCallback(async () => {
    if (!form || form.working || !isCurrent(form) || !form.checked.result.staged) return;
    if (publishing.current || abort.current) return;
    publishing.current = true;
    update({ working: 'importing', problem: '' });
    try {
      const answer = await publishStaged(form.checked.result.staged.id);
      if (!answer.upload) throw new ApiError('bad_response', 'Missing upload id.');
      setState(null);
      follow(form.file.name, answer.upload.id);
    } catch (error) {
      const stale = needsNewCheck(error);
      update({ working: undefined, problem: publishProblem(error), ...(stale ? { checked: undefined } : {}) });
    } finally {
      publishing.current = false;
    }
  }, [form, update, follow]);

  return { state, open, refuse, close, edit, check, publish };
}

export type ImportDialog = ReturnType<typeof useImportDialog>;
