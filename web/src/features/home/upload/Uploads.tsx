/* The browser's uploads, held above the pages: they go on, and stay in sight, while the person
   moves between them. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { addsProjects, useAccount } from '../../../app/account.js';
import { useOpenOrganisation } from '../../../app/organisations.js';
import { inProgress, useActivity, type UploadItem, type Waiting } from '../useActivity.js';
import { listedRow, ownRow, useFinished, type Row } from './rows.js';
import { UploadPanel } from './UploadPanel.js';
import { busy, useBundleUpload, type BundleUpload } from './useBundleUpload.js';

const Context = createContext<BundleUpload | undefined>(undefined);

export function useUploads(): BundleUpload {
  const upload = useContext(Context);
  if (!upload) throw new Error('No uploads above this page.');
  return upload;
}

/** When an upload in progress finishes or a new one starts, the project list may have changed. */
function useProjectsFollow(uploads: readonly UploadItem[] | undefined) {
  const client = useQueryClient();
  const running = inProgress(uploads)
    .map((u) => u.id)
    .join(',');
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ['projects'] });
  }, [client, running]);
}

/** The owner's uploads, asked again on a timer only while that helps: for Home, or for this tab's
    own upload once the installation has it. Coming to Home asks at once. */
function useListed(enabled: boolean, upload: BundleUpload, home: boolean) {
  const client = useQueryClient();
  const own = busy(upload.state) && 'id' in upload.state;
  const waiting: Waiting = own ? 'own' : home ? 'home' : undefined;
  const activity = useActivity(enabled, waiting).data?.uploads;
  useEffect(() => {
    if (home) void client.invalidateQueries({ queryKey: ['activity'] }, { cancelRefetch: false });
  }, [client, home]);
  return activity;
}

/** This page's upload first, then what else the installation lists, then what has finished;
    without those closed here. Away from Home only this page's own upload is shown, so that an old
    refused one does not lie over every review. */
function useRows(upload: BundleUpload) {
  const session = useAccount().data;
  const may = addsProjects(session);
  const home = useLocation().pathname === '/';
  // Uploads not yet published, once it is known this person may add projects somewhere.
  const activity = useListed(may, upload, home);
  useProjectsFollow(activity);
  const finished = useFinished(activity);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const own = ownRow(upload, activity ?? []);
  const others = [...(activity ?? []).map(listedRow), ...finished].filter((row) => row.id !== own?.id);
  const all: Row[] = [...(own ? [own] : []), ...(home ? others : [])];
  const rows = may ? all.filter((row) => !closed.has(row.key)) : [];
  const close = () => setClosed(new Set([...closed, ...all.flatMap((row) => [row.key, row.id ?? row.key])]));
  return { rows, close };
}

export function Uploads({ children }: { children: ReactNode }) {
  const upload = useBundleUpload(useOpenOrganisation()?.id);
  const { rows, close } = useRows(upload);
  return (
    <Context.Provider value={upload}>
      {children}
      {rows.length > 0 && <UploadPanel rows={rows} onClose={close} />}
    </Context.Provider>
  );
}
