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
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists projects', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ projects: [{ id: 'p1', name: 'Scarab app', createdAt: '2026-12-13T04:30:00Z' }] }),
    );
    renderHome();
    expect(await screen.findByText('Scarab app')).toBeInTheDocument();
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
