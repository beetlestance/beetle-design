import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ofBytes } from './upload/words.js';
import { busy, type BundleUpload, type UploadState } from './upload/useBundleUpload.js';
import { useFileDrop } from './upload/useFileDrop.js';

const counted = (done: number, total: number) => `${done.toLocaleString()} of ${total.toLocaleString()}`;

function Progress({ state }: { state: UploadState }) {
  switch (state.step) {
    case 'idle':
    case 'failed':
      return null;
    case 'reading':
      return (
        <>
          Reading {state.name}: {counted(state.done, state.total)} files checked
        </>
      );
    case 'sending':
      return (
        <>
          Sending {state.name}: {ofBytes(state.sent, state.total)}
        </>
      );
    case 'checking':
      return <>Checking images in {state.name}.</>;
    case 'published':
      return (
        <>
          Published {state.project.name}, revision {state.revision}.
        </>
      );
  }
}

/** How far reading or sending is; checking is counted in the uploads panel. */
function done(state: UploadState): number | undefined {
  if (state.step === 'reading') return state.total > 0 ? state.done / state.total : 0;
  if (state.step === 'sending') return state.total > 0 ? state.sent / state.total : 0;
  return undefined;
}

/** The status line, announced politely, with its bar; a failure is an alert with its sentence. */
export function UploadStatusLine({ state }: { state: UploadState }) {
  const part = done(state);
  return (
    <>
      <p className="upload-status" role="status">
        <Progress state={state} />
      </p>
      {part !== undefined && (
        <div className="up-prog" aria-hidden="true">
          <span style={{ width: `${part * 100}%` }} />
        </div>
      )}
      {state.step === 'failed' && (
        <p className="up-problem" role="alert">
          {state.name} — {state.message}
        </p>
      )}
    </>
  );
}

/** One .zip at a time, dropped on `zone` or chosen: the input, and what to say of more than one. */
function useChoose(upload: BundleUpload) {
  const input = useRef<HTMLInputElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState('');
  const working = busy(upload.state);
  const { start } = upload;
  const take = useCallback(
    (files: FileList | null) => {
      setProblem('');
      if (!files || files.length === 0) return;
      if (files.length > 1) return setProblem('Choose one .zip file at a time.');
      void start(files[0] as File);
    },
    [start],
  );
  const over = useFileDrop(zone, !working, take);
  const field = (
    <input
      ref={input}
      type="file"
      accept=".zip,application/zip"
      aria-label="Screenshots .zip file"
      hidden
      onChange={(event) => {
        take(event.target.files);
        event.target.value = '';
      }}
    />
  );
  return { zone, over, working, problem, field, choose: () => input.current?.click() };
}

const Problem = ({ text }: { text: string }) =>
  text && (
    <p className="up-problem" role="alert">
      {text}
    </p>
  );

/** "Upload a .zip": drop one .zip on the card, or choose it from the drop zone. A bundle is
    read and checked in this page, then sent through the same steps and checks as a push (decision
    017); Playwright output opens the import dialog, which the installation converts. */
export function UploadWay({ upload }: { upload: BundleUpload }) {
  const { zone, over, working, problem, field, choose } = useChoose(upload);
  return (
    <div ref={zone} className={`way upload-way${over ? ' is-over' : ''}`}>
      <h3>Upload a .zip</h3>
      <p>A Beetle Design bundle, or a zipped Playwright output folder (report.json and results/).</p>
      {field}
      <button type="button" className="drop" disabled={working} onClick={choose}>
        {working ? 'Uploading' : 'Drop a .zip here, or choose a file'}
      </button>
      <Problem text={problem} />
    </div>
  );
}

interface SentProps {
  upload: BundleUpload;
  onClose: () => void;
}

/** What Add project shows once a file is chosen: how it goes, then what became of it. */
export function UploadSent({ upload, onClose }: SentProps) {
  const { zone, over, working, problem, field, choose } = useChoose(upload);
  const { state } = upload;
  return (
    <>
      {state.step !== 'published' && (
        <div ref={zone} className={`upload-again${over ? ' is-over' : ''}`}>
          <p>Drop a .zip here, or choose one</p>
          {field}
          <button type="button" className="btn ghost" disabled={working} onClick={choose}>
            Choose a .zip
          </button>
        </div>
      )}
      <UploadStatusLine state={state} />
      <Problem text={problem} />
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onClose}>
          Close
        </button>
        {upload.retry && (
          <button type="button" className="btn" onClick={upload.retry}>
            Retry
          </button>
        )}
        {working && (
          <button type="button" className="btn" disabled>
            Uploading
          </button>
        )}
        {state.step === 'published' && (
          <Link className="btn" to={`/projects/${encodeURIComponent(state.project.id)}/review`} onClick={onClose}>
            Open it
          </Link>
        )}
      </div>
    </>
  );
}
