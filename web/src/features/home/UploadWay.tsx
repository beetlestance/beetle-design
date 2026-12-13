import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ofBytes } from './UploadRow.js';
import { busy, type BundleUpload, type UploadState } from './upload/useBundleUpload.js';
import { useFileDrop } from './upload/useFileDrop.js';

function Progress({ state }: { state: UploadState }) {
  switch (state.step) {
    case 'idle':
      return null;
    case 'reading':
      return (
        <>
          Reading {state.name}: {state.done.toLocaleString()} of {state.total.toLocaleString()} files checked
        </>
      );
    case 'sending':
      return (
        <>
          Sending {state.name}: {ofBytes(state.sent, state.total)}
        </>
      );
    case 'checking':
      return <>Checking images in {state.name}; progress is under Uploads.</>;
    case 'published':
      return (
        <>
          Published {state.project.name}, revision {state.revision}.{' '}
          <Link to={`/projects/${encodeURIComponent(state.project.id)}/review`}>Open it</Link>
        </>
      );
    case 'failed':
      return null;
  }
}

/** The status line, announced politely; a failure is an alert with its sentence. */
function Status({ state }: { state: UploadState }) {
  return (
    <>
      <p className="quiet upload-status" role="status">
        <Progress state={state} />
      </p>
      {state.step === 'failed' && (
        <p className="up-problem" role="alert">
          {state.name} was not uploaded. {state.message}
        </p>
      )}
    </>
  );
}

/** "Upload a bundle": choose or drop one .zip of a bundle folder. It is read and checked in this
    page, then sent through the same steps and checks as a push (decision 017). */
export function UploadWay({ upload }: { upload: BundleUpload }) {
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
  return (
    <div ref={zone} className={`way upload-way${over ? ' is-over' : ''}`}>
      <h2>Upload a bundle</h2>
      <p>
        A .zip of a bundle folder: manifest.json and the files it names. This page unpacks and checks it, then sends it
        through the same checks as a push.
      </p>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        aria-label="Bundle .zip file"
        hidden
        onChange={(event) => {
          take(event.target.files);
          event.target.value = '';
        }}
      />
      <button type="button" className="btn" disabled={working} onClick={() => input.current?.click()}>
        {working ? 'Uploading' : 'Choose a .zip'}
      </button>
      <p className="quiet">or drop it here.</p>
      <Status state={upload.state} />
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
