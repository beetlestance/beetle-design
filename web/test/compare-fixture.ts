/* Two revisions of the Review fixture's project for comparison tests. After is the fixture's
   revision (abc123); Before (abc122) arrived a day earlier. Between them: Home's Scarab desktop
   shot changed, its Darkroom desktop shot is unchanged, its Scarab phone shot was added,
   Upgrade's Scarab desktop shot was removed, and Checkout error's slot cannot be paired (one
   capture After, two Before). */
import { manifest, revision, sha, summary } from './revision-fixture.js';

export const AFTER = 'f'.repeat(32);
export const BEFORE = 'e'.repeat(32);
export const OTHER = 'd'.repeat(32);
export const API = '/api/v1/projects/scarab-app';

const at = (id: string, label: string, createdAt: string) => ({ id, label, createdAt });
export const afterRef = at(AFTER, 'abc123', '2026-12-13T05:00:00Z');
export const beforeRef = at(BEFORE, 'abc122', '2026-12-12T05:00:00Z');

const item = (ref: typeof afterRef) => ({ ...ref, summary: { cases: 3, shots: 4 } });
export const twoRevisions = {
  project: { id: 'scarab-app', name: 'Scarab app' },
  revisions: [item(afterRef), item(beforeRef)],
  total: 2,
  next: null,
};
export const oneRevision = { ...twoRevisions, revisions: [item(afterRef)], total: 1 };

const capture = (shot: string, c: string, width = 1440, height = 900) => ({ shot, sha256: sha(c), width, height });
const slot = (kase: string, skin: string, viewport: string) => ({ case: kase, variant: '', skin, viewport });

export const comparison = {
  project: { id: 'scarab-app', name: 'Scarab app' },
  before: beforeRef,
  after: afterRef,
  counts: { changed: 1, added: 1, removed: 1, ambiguous: 3, unchanged: 1 },
  entries: [
    {
      kind: 'changed',
      ...slot('home', 'scarab', 'desktop'),
      before: capture('home-scarab-desktop', '9', 1440, 1000),
      after: capture('home-scarab-desktop', 'a'),
    },
    { kind: 'added', ...slot('home', 'scarab', 'phone'), before: null, after: capture('home-scarab-phone', 'c') },
    {
      kind: 'ambiguous',
      ...slot('checkout-error', 'scarab', 'desktop'),
      before: null,
      after: capture('checkout-error-scarab-desktop', 'd'),
    },
    {
      kind: 'ambiguous',
      ...slot('checkout-error', 'scarab', 'desktop'),
      before: capture('checkout-error-old-1', '6'),
      after: null,
    },
    {
      kind: 'ambiguous',
      ...slot('checkout-error', 'scarab', 'desktop'),
      before: capture('checkout-error-old-2', '7'),
      after: null,
    },
    {
      kind: 'removed',
      ...slot('upgrade', 'scarab', 'desktop'),
      before: capture('upgrade-scarab-desktop', '8'),
      after: null,
    },
  ],
};

/** Before itself, read for a removed capture's case title. */
export const beforeRevision = {
  ...revision,
  revision: { ...beforeRef, summary },
  manifest: {
    ...manifest,
    product: { ...manifest.product, revision: 'abc122' },
    shots: [
      ...manifest.shots,
      {
        id: 'upgrade-scarab-desktop',
        case: 'upgrade',
        variant: '',
        skin: 'scarab',
        viewport: 'desktop',
        file: 'shots/upgrade-scarab-desktop.png',
        width: 1440,
        height: 900,
        sha256: sha('8'),
      },
    ],
  },
  files: { ...revision.files, 'shots/upgrade-scarab-desktop.png': sha('8') },
  images: {
    ...revision.images,
    [sha('8')]: { width: 1440, height: 900, thumbnail: { sha256: sha('7'), width: 480, height: 300 } },
  },
};

export const regions = (over: Record<string, unknown> = {}) => ({
  before: sha('9'),
  after: sha('a'),
  outcome: 'compared',
  reason: null,
  visible: true,
  mostDiffers: false,
  regions: [
    { x: 10, y: 20, width: 100, height: 50 },
    { x: 400, y: 300, width: 80, height: 40 },
  ],
  onlyBefore: [{ x: 0, y: 900, width: 1440, height: 100 }],
  onlyAfter: [],
  ...over,
});

export const LIST_URL = `${API}/revisions?limit=50`;
export const compareUrl = (before = BEFORE) => `${API}/compare?before=${before}&after=${AFTER}`;
export const REGIONS_URL = `${API}/compare/regions?before=${sha('9')}&after=${sha('a')}`;
