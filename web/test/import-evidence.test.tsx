// @vitest-environment jsdom
/* What a Playwright import adds to Review: a test.fixme case that was not captured, a failed
   comparison's run images, a skin missing a shot another skin has, and a finding's details. */
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CaseDetails } from '../src/features/review/CaseDetails.js';
import { FindingDetails } from '../src/features/review/FindingDetails.js';
import { buildModel, hasProblems } from '../src/features/review/model.js';
import { stageModes } from '../src/features/review/stageModes.js';
import { revision, sha } from './revision-fixture.js';

const failed = {
  ...revision.manifest.shots[3]!,
  evidence: {
    actual: 'shots/checkout-error-scarab-desktop.actual.png',
    diff: 'shots/checkout-error-scarab-desktop.diff.png',
  },
};
const manifest = {
  ...revision.manifest,
  cases: [
    ...revision.manifest.cases,
    {
      id: 'wizard',
      section: 'Checkout',
      title: 'Wizard',
      status: 'known-issue',
      note: 'Layout pending',
      expectedViewports: [],
    },
  ],
  shots: [...revision.manifest.shots.slice(0, 3), failed],
  findings: [
    {
      ...revision.manifest.findings[0]!,
      selector: '#pay',
      snippet: '<button id="pay">Pay</button>',
      unmeasured: 'The scan has no rectangle for this node.',
    },
  ],
};
const response = {
  ...revision,
  manifest,
  files: {
    ...revision.files,
    'shots/checkout-error-scarab-desktop.actual.png': sha('6'),
    'shots/checkout-error-scarab-desktop.diff.png': sha('7'),
  },
  images: {
    ...revision.images,
    [sha('6')]: { ...revision.images[sha('a')]!, thumbnail: { sha256: sha('8'), width: 480, height: 300 } },
    [sha('7')]: { ...revision.images[sha('a')]!, thumbnail: { sha256: sha('9'), width: 480, height: 300 } },
  },
};
const model = () => buildModel(response as never, manifest as never);

describe('Imported evidence in Review', () => {
  it('reads a known issue that expects nothing and has no shot as not captured, with its note', () => {
    const problems = model().problemsOf('wizard');
    expect(problems.notCaptured).toBe('Layout pending');
    expect(problems.known).toBe(false);
    expect(hasProblems(problems)).toBe(true);
    // A known issue with expected viewports stays a known issue.
    expect(model().problemsOf('upgrade')).toMatchObject({ known: true, notCaptured: undefined });
  });

  it('names the skin that has a shot another skin is missing', () => {
    expect(model().problemsOf('home').missing).toEqual([]);
    expect(model().problemsOf('checkout-error').missing).toEqual([]);
    const upgrade = model().problemsOf('upgrade').missing;
    expect(upgrade.map((m) => [m.skin, m.has])).toEqual([
      ['scarab', undefined],
      ['darkroom', undefined],
    ]);
  });

  it('lists a failed comparison as changed and serves its images', () => {
    const m = model();
    expect(m.problemsOf('checkout-error').changed.map((s) => s.id)).toEqual(['checkout-error-scarab-desktop']);
    const evidence = m.evidence(m.shotById('checkout-error-scarab-desktop')!);
    expect(evidence?.actual?.sha256).toBe(sha('6'));
    expect(evidence?.diff?.sha256).toBe(sha('7'));
    expect(m.evidence(m.shotById('home-scarab-desktop')!)).toBeUndefined();
  });

  it('offers the run images in the Comparison tray, with skins unavailable', () => {
    const m = model();
    const modes = stageModes(m, m.shotById('checkout-error-scarab-desktop')!);
    const skins = modes.find((o) => o.key === 'skins');
    expect(skins?.disabled).toBe(true);
    expect(skins?.title).toContain('this run’s comparison is for Scarab only');
    expect(modes.find((o) => o.key === 'diff')?.title).toContain('the diff image from this run');
    const plain = stageModes(m, m.shotById('home-scarab-desktop')!);
    expect(plain.find((o) => o.key === 'skins')?.disabled).toBe(false);
  });

  it('shows a finding’s measurement, selector and HTML once each', () => {
    const m = model();
    render(<FindingDetails model={m} finding={m.findings[0]!} />);
    expect(screen.getByText('Not measured on the screenshot.').parentElement).toHaveTextContent(
      'Not measured on the screenshot. The scan has no rectangle for this node.',
    );
    expect(screen.getByText('#pay')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy selector' })).toBeInTheDocument();
    expect(screen.getByText('<button id="pay">Pay</button>')).toBeInTheDocument();
    expect(screen.getByText('Scarab · Desktop', { exact: false })).toBeInTheDocument();
  });

  it('gives a not-captured case one status line and no repeated note', () => {
    const m = model();
    const client = new QueryClient();
    const close = vi.fn();
    render(
      <QueryClientProvider client={client}>
        <CaseDetails model={m} item={m.caseById('wizard')!} onClose={close} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Not captured: Layout pending')).toBeInTheDocument();
    expect(screen.queryByText('Note')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Problems' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Close/ }));
    expect(close).toHaveBeenCalled();
  });
});
