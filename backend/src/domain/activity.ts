/** An upload that has not become a revision: still arriving, being checked, or refused. Home lists
    these so nothing is dropped silently (app-states plan, Home). */
export interface UploadActivity {
  id: string;
  state: 'open' | 'checking' | 'refused';
  createdAt: string;
  /** The project id the client asked for, if any. */
  project: string | null;
  /** The organisation the project is in, or the upload was for. */
  organisation: string | null;
  /** The manifest's product name and revision, once the manifest was read at seal. */
  product: { name: string; revision: string } | null;
  /** Files and bytes the installation holds, of those the upload declared. */
  files: { received: number; total: number };
  bytes: { received: number; total: number };
  images?: { checked: number; total: number };
  reason?: string;
}

/** The newest activity, at most `listed`, and how many uploads there are in all. */
export interface Activity {
  uploads: UploadActivity[];
  total: number;
}

/** The most uploads one activity answer lists. */
export const activityListed = 50;
