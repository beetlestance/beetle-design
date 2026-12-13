/* A small revision for Review tests: three cases in two sections, four shots, one board, one
   finding on the only scanned shot. */
export const sha = (c: string) => c.repeat(64);
const shot = (id: string, kase: string, skin: string, viewport: string, c: string) => ({
  id,
  case: kase,
  variant: '',
  skin,
  viewport,
  file: `shots/${id}.png`,
  width: 1440,
  height: 900,
  sha256: sha(c),
});

export const manifest = {
  version: 1,
  product: { name: 'Scarab app', revision: 'abc123', generatedAt: '2026-12-13T05:00:00Z', generator: 'test 1' },
  skins: [
    { id: 'scarab', label: 'Scarab' },
    { id: 'darkroom', label: 'Darkroom' },
  ],
  viewports: [
    { id: 'desktop', label: 'Desktop', width: 1440 },
    { id: 'phone', label: 'Phone', width: 390 },
  ],
  cases: [
    {
      id: 'home',
      section: 'Home',
      title: 'Home page',
      board: 'Home / Default',
      status: 'captured',
      expectedViewports: ['desktop'],
    },
    { id: 'checkout-error', section: 'Checkout', title: 'Checkout error', status: 'captured', expectedViewports: [] },
    {
      id: 'upgrade',
      section: 'Checkout',
      title: 'Upgrade',
      status: 'known-issue',
      note: 'Banner overlaps',
      expectedViewports: ['desktop'],
    },
  ],
  shots: [
    shot('home-scarab-desktop', 'home', 'scarab', 'desktop', 'a'),
    shot('home-darkroom-desktop', 'home', 'darkroom', 'desktop', 'b'),
    shot('home-scarab-phone', 'home', 'scarab', 'phone', 'c'),
    shot('checkout-error-scarab-desktop', 'checkout-error', 'scarab', 'desktop', 'd'),
  ],
  scans: [{ shot: 'checkout-error-scarab-desktop', tool: 'axe' }],
  findings: [
    {
      shot: 'checkout-error-scarab-desktop',
      tool: 'axe',
      rule: 'color-contrast',
      impact: 'serious',
      message: 'Low contrast',
    },
  ],
  boards: [{ case: 'home', viewport: 'desktop', file: 'boards/home.png' }],
};

const image = (thumb: string) => ({
  width: 1440,
  height: 900,
  thumbnail: { sha256: sha(thumb), width: 480, height: 300 },
});
export const summary = {
  cases: 3,
  shots: 4,
  skins: 2,
  viewports: 2,
  boards: 1,
  scannedShots: 1,
  findings: 1,
  missingShots: 2,
};
export const revision = {
  project: { id: 'scarab-app', name: 'Scarab app' },
  revision: { id: 'f'.repeat(32), label: 'abc123', createdAt: '2026-12-13T05:00:00Z', summary },
  manifest,
  files: {
    'shots/home-scarab-desktop.png': sha('a'),
    'shots/home-darkroom-desktop.png': sha('b'),
    'shots/home-scarab-phone.png': sha('c'),
    'shots/checkout-error-scarab-desktop.png': sha('d'),
    'boards/home.png': sha('e'),
  },
  images: {
    [sha('a')]: image('1'),
    [sha('b')]: image('2'),
    [sha('c')]: image('3'),
    [sha('d')]: image('4'),
    [sha('e')]: image('5'),
  },
};
