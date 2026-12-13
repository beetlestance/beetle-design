// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Home } from '../src/features/home/Home.js';

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Home', () => {
  it('shows the first-run card on an empty installation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ projects: [] }));
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Review every screen before it is built.' })).toBeInTheDocument();
    expect(screen.getByText('docker compose run --rm setup token')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists projects with the counts of their latest revision, never hiding unscanned shots', async () => {
    const summary = {
      cases: 205,
      shots: 490,
      skins: 2,
      viewports: 3,
      boards: 170,
      scannedShots: 39,
      findings: 12,
      missingShots: 6,
    };
    const latest = { id: 'r1', label: 'abc123', createdAt: '2026-12-13T05:00:00Z', summary };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ projects: [{ id: 'p1', name: 'Scarab app', createdAt: '2026-12-13T04:30:00Z', latest }] }),
    );
    renderHome();
    expect(await screen.findByText('Scarab app')).toBeInTheDocument();
    expect(screen.getByText('6 expected shots missing')).toBeInTheDocument();
    expect(screen.getByText('39 scanned, 451 not scanned')).toBeInTheDocument();
    expect(screen.getByText(/abc123, arrived/)).toBeInTheDocument();
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
  });

  it('says the installation is not answering, and Retry recovers', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetch.mockResolvedValue(json({ projects: [] }));
    renderHome();
    expect(await screen.findByRole('alert')).toHaveTextContent('Beetle Design is not answering');
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: /Review every screen/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never shows an answer that breaks the contract as a project list', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ projects: [{ id: 'p1' }] }));
    renderHome();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/Review every screen/)).not.toBeInTheDocument();
  });
});
