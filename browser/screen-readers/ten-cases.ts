/* A synthetic ten-case project for the screen-reader runs: one desktop shot per case, each a flat
   grey PNG, titles that are easy to hear apart. Built in memory as a bundle .zip. */
import { createHash } from 'node:crypto';
import { png, zip } from '../upload-zips.js';

export const TEN_CASES_PROJECT = 'ten-cases';

/** The cases, by id and title. The queue may order them differently, so checks look titles up. */
export const TEN_CASES: readonly { id: string; title: string }[] = [
  { id: 'welcome', title: 'Welcome screen' },
  { id: 'sign-in', title: 'Sign in form' },
  { id: 'inbox', title: 'Task inbox' },
  { id: 'task', title: 'Task detail' },
  { id: 'new-task', title: 'New task form' },
  { id: 'search', title: 'Search results' },
  { id: 'settings', title: 'Account settings' },
  { id: 'profile', title: 'Profile page' },
  { id: 'alerts', title: 'Notification list' },
  { id: 'archive', title: 'Archive view' },
];

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** The bundle (manifest and shots) as a .zip, for POST /api/v1/imports/bundle. */
export function tenCasesZip(revision: string): Buffer {
  const files = TEN_CASES.map((c, n) => ({ c, data: png(640, 400, 60 + n * 16) }));
  const manifest = {
    version: 1,
    product: { name: 'Ten Cases', revision, generatedAt: new Date().toISOString(), generator: 'screen-reader runs' },
    skins: [{ id: 'default', label: 'Default' }],
    viewports: [{ id: 'desktop', label: 'Desktop', width: 1440 }],
    cases: TEN_CASES.map((c) => ({
      id: c.id,
      section: 'App',
      title: c.title,
      status: 'captured',
      expectedViewports: ['desktop'],
    })),
    shots: files.map(({ c, data }) => ({
      id: `${c.id}-desktop`,
      case: c.id,
      variant: '',
      skin: 'default',
      viewport: 'desktop',
      file: `shots/${c.id}-desktop.png`,
      width: 640,
      height: 400,
      sha256: sha256(data),
    })),
    scans: [],
    findings: [],
    boards: [],
  };
  return zip([
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) },
    ...files.map(({ c, data }) => ({ name: `shots/${c.id}-desktop.png`, data })),
  ]);
}
